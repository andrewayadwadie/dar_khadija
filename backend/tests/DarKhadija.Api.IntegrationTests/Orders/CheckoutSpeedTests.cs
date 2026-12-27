using System.Collections.Concurrent;
using System.Diagnostics;
using System.Globalization;
using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Api.IntegrationTests.Search;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>
/// T058: SC-002, SC-003 and SC-004, in a shop with 20,000 products and 50,000 orders of 10,000 customers. Filling it takes minutes,
/// so it runs only with CHECKOUT_SPEED=1, and alone.
/// </summary>
public sealed class CheckoutSpeedTests(Backing backing, ITestOutputHelper output)
{
    private const int Buyers = 100;
    private const int Pieces = 5;
    private const int AtOnce = 10;
    private const int Orders = 50_000;
    private const int Customers = 10_000;
    private const int PerDay = 100;
    private const int Batch = 500;

    private static readonly string[] FirstNames = ["منى", "سارة", "فاطمة", "أمينة", "هدى", "نورهان", "إيمان", "ياسمين", "دعاء", "رحمة", "آية"];

    private static readonly string[] LastNames = ["أحمد", "إبراهيم", "عبد الله", "حسن", "السيد", "مصطفى", "طه", "فؤاد", "الشافعي", "رضا"];

    private static readonly ParallelOptions AFewAtATime = new() { MaxDegreeOfParallelism = 4 };

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Ordering_is_quick_and_exact_and_any_order_is_found_among_50000()
    {
        Assert.SkipUnless(Environment.GetEnvironmentVariable("CHECKOUT_SPEED") == "1", "Set CHECKOUT_SPEED=1 to measure.");
        await using var shop = await OrderSetup.StartAsync(backing, new()
        {
            ["Otp:AttemptsPer10Minutes"] = "10000",
            ["Checkout:AttemptsPer10Minutes"] = "10000",
        });
        await shop.ChangeSettingsAsync(maxOpenOrders: 20);
        var filling = Stopwatch.GetTimestamp();
        await SearchSpeedTests.FillAsync(shop.Api, shop.Owner);

        // The dashboard names every variant after its product is saved. These were written straight away.
        await shop.Api.WithDbAsync(db => db.ProductVariants.Where(variant => variant.Sku == null)
            .ExecuteUpdateAsync(set => set.SetProperty(variant => variant.Sku, variant => "SPEED-" + variant.Id), Token));
        await FillOrdersAsync(shop);
        output.WriteLine($"filled in {Stopwatch.GetElapsedTime(filling).TotalSeconds:0} s");

        // Everyone buys other pieces, first one after the other and then ten at a time.
        var bags = await Speed.BagsAsync(shop.Api, Buyers * 2, Pieces);
        List<Buyer> buyers = [];
        foreach (var bag in bags.Take(Buyers))
        {
            buyers.Add(await shop.BuyerAsync(Phone("010", buyers.Count), [.. bag.Select(variant => (variant, 1))]));
        }

        List<double> quoting = [], ordering = [];
        foreach (var buyer in buyers)
        {
            quoting.Add(await Speed.TimeAsync(() => Buyer.QuoteAsync(buyer.Shopper, shop.Cairo)));
            var seen = await buyer.SeenAsync(shop.Cairo);
            ordering.Add(await TimeOrderAsync(buyer, seen));
        }

        var together = new ConcurrentBag<double>();
        var ready = new List<(Buyer Buyer, object Seen)>();
        foreach (var (buyer, bag) in buyers.Zip(bags.Skip(Buyers)))
        {
            await PutAsync(buyer, bag);
            ready.Add((buyer, await buyer.SeenAsync(shop.Cairo)));
        }

        await Parallel.ForEachAsync(ready, new ParallelOptions { MaxDegreeOfParallelism = AtOnce, CancellationToken = Token },
            async (next, _) => together.Add(await TimeOrderAsync(next.Buyer, next.Seen)));

        // The largest order there is: every line that a bag can hold.
        List<double> large = [];
        foreach (var (buyer, bag) in buyers.Zip(await Speed.BagsAsync(shop.Api, 20, CartLimits.MaxLines)))
        {
            await PutAsync(buyer, bag);
            large.Add(await TimeOrderAsync(buyer, await buyer.SeenAsync(shop.Cairo)));
        }

        await RaceAsync(shop, buyers);

        output.Report($"the quote of {Pieces} lines", quoting);
        var single = output.Report($"placing an order of {Pieces} lines, one after the other", ordering);
        var busy = output.Report($"placing an order of {Pieces} lines, {AtOnce} at a time", [.. together]);
        var full = output.Report($"placing an order of {CartLimits.MaxLines} lines", large);
        var slowest = await SearchAsync(shop);

        Assert.InRange(single, 0, 500); // SC-003
        Assert.InRange(busy, 0, 500);
        Assert.InRange(full, 0, 500);
        Assert.InRange(slowest, 0, 1000); // SC-004 gives the admin 5 s, and most of them are for typing.
    }

    /// <summary>SC-002: a hundred customers confirm at the same moment, and five pieces are left.</summary>
    private async Task RaceAsync(OrderSetup shop, List<Buyer> buyers)
    {
        var (product, variant) = await shop.Catalog.StockedAsync(5, "The last five");
        var ready = new List<(Buyer Buyer, object Seen)>();
        foreach (var buyer in buyers)
        {
            await PutAsync(buyer, [variant]);
            ready.Add((buyer, await buyer.SeenAsync(shop.Cairo)));
        }

        var start = Stopwatch.GetTimestamp();
        var answers = await Task.WhenAll(ready.Select(next => Task.Run(() => next.Buyer.ConfirmAsync(next.Seen))));
        output.WriteLine($"{answers.Length} buyers of the last 5 pieces, all answered in {Stopwatch.GetElapsedTime(start).TotalMilliseconds:0} ms");

        Assert.Equal(5, answers.Count(answer => answer.Status == HttpStatusCode.Created));
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.Created),
            answer => answer.Refused(HttpStatusCode.Conflict, "OUT_OF_STOCK"));
        Assert.Equal(0, await shop.StockAsync(variant));
        Assert.Equal(5, await shop.Api.WithDbAsync(db =>
            db.OrderItems.Where(item => item.ProductId == product).SumAsync(item => item.Quantity, Token)));
    }

    /// <summary>What the staff type into the search. Gives the slowest 95th percentile of a number or a phone back.</summary>
    private async Task<double> SearchAsync(OrderSetup shop)
    {
        var known = await shop.Api.WithDbAsync(db => (
                from order in db.Orders
                join customer in db.Customers on order.CustomerId equals customer.Id
                where order.Id % 1000 == 7
                select new { order.Number, order.RecipientName, order.RecipientPhone, customer.Phone })
            .Take(50).ToListAsync(Token));

        async Task<double> MeasureAsync(string what, IEnumerable<string> typed)
        {
            List<double> times = [];
            foreach (var text in typed)
            {
                var found = 0;
                times.Add(await Speed.TimeAsync(async () =>
                {
                    var answer = await shop.Owner.PostAsync("/orders/search", new { q = text });
                    found = answer.Ok().Json.GetProperty("total").GetInt32();
                    return answer;
                }));
                Assert.True(found > 0, $"Nothing found by {what}.");
            }

            return output.Report($"search by {what}", times);
        }

        await MeasureAsync("a number, the first time", [known[0].Number]);
        double[] slowest =
        [
            await MeasureAsync("a number", known.Select(order => order.Number)),
            await MeasureAsync("the day of a number", known.Select(order => order.Number[..9])),
            await MeasureAsync("the recipient's phone", known.Select(order => order.RecipientPhone!.Value)),
            await MeasureAsync("the customer's phone", known.Select(order => order.Phone!.Value)),
        ];
        await MeasureAsync("a name", known.Select(order => order.RecipientName!));

        List<double> listing = [], counting = [];
        for (var page = 1; page <= 20; page++)
        {
            var body = new { page };
            listing.Add(await Speed.TimeAsync(() => shop.Owner.PostAsync("/orders/search", body)));
            counting.Add(await Speed.TimeAsync(() => shop.Owner.GetAsync("/orders/counts")));
        }

        output.Report("the list without a filter", listing);
        output.Report("the counts, asked every 20 s", counting);
        return slowest.Max();
    }

    private static async Task PutAsync(Buyer buyer, IEnumerable<int> bag)
    {
        foreach (var variant in bag)
        {
            (await buyer.Shopper.AddAsync(variant)).Ok();
        }
    }

    internal static async Task<double> TimeOrderAsync(Buyer buyer, object seen)
    {
        var start = Stopwatch.GetTimestamp();
        var answer = await buyer.ConfirmAsync(seen);
        var took = Stopwatch.GetElapsedTime(start).TotalMilliseconds;
        answer.Created();
        return took;
    }

    internal static string Phone(string network, int number) => string.Create(CultureInfo.InvariantCulture, $"{network}{number:00000000}");

    /// <summary>Orders of the last days, 100 a day and most of them closed. One in four goes to somebody else, one in ten is cancelled.</summary>
    /// <param name="orders">A multiple of 500.</param>
    /// <param name="coupon">Every order has it (012).</param>
    internal static async Task FillOrdersAsync(OrderSetup shop, int orders = Orders, Coupon? coupon = null)
    {
        var now = shop.Api.Clock.UtcNow;
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(shop.Api.ConnectionString, sql => sql.EnableRetryOnFailure()).Options;
        var admin = await shop.Api.WithDbAsync(db => db.AdminUsers.Select(found => found.Id).FirstAsync(Token));
        var variants = await shop.Api.WithDbAsync(db => db.ProductVariants.AsNoTracking()
            .Where(variant => variant.StockQuantity == 8).OrderByDescending(variant => variant.Id).Take(Batch).ToListAsync(Token));
        var cairo = await shop.Api.WithDbAsync(db => db.Governorates.AsNoTracking().SingleAsync(found => found.Id == shop.Cairo, Token));

        // Whoever is there already is measured later, some with a coupon for a first order.
        var known = await shop.Api.WithDbAsync(db => db.Customers.MaxAsync(customer => (int?)customer.Id, Token)) ?? 0;
        await Parallel.ForEachAsync(Batches(Customers), AFewAtATime, async (from, token) =>
        {
            await using var db = new AppDbContext(options);
            db.ChangeTracker.AutoDetectChangesEnabled = false;
            for (var n = from; n < from + Batch; n++)
            {
                db.Customers.Add(Customer.Register(
                    PhoneNumber.CreateEgyptianMobile(Phone("012", n)).Value,
                    CustomerDetails.Create(Name(n), new DateOnly(1995, 5, 1), Gender.Female, null, DateOnly.FromDateTime(now)).Value,
                    Language.Ar, new Agreement(IsNeeded: false, IsGiven: false), now).Value);
            }

            await db.SaveChangesAsync(token);
        });
        var customers = await shop.Api.WithDbAsync(db => db.Customers.AsNoTracking()
            .Where(customer => customer.Id > known).OrderBy(customer => customer.Id).ToListAsync(Token));

        await Parallel.ForEachAsync(Batches(orders), AFewAtATime, async (from, token) =>
        {
            await using var db = new AppDbContext(options);
            db.ChangeTracker.AutoDetectChangesEnabled = false;
            for (var n = from; n < from + Batch; n++)
            {
                db.Orders.Add(Make(n, customers[n * 7 % customers.Count], cairo, variants, admin, now, coupon));
            }

            await db.SaveChangesAsync(token);
        });
    }

    private static Order Make(int n, Customer customer, Governorate cairo, List<ProductVariant> variants, int admin, DateTime now, Coupon? coupon)
    {
        var placed = now.AddDays(-n / PerDay).AddMinutes(-(n % PerDay) - 1);
        var number = string.Create(CultureInfo.InvariantCulture, $"DK-{CairoTime.DateAt(placed):yyMMdd}-{n % PerDay * 97:0000}");
        var (first, second) = (variants[n % variants.Count], variants[(n + 1) % variants.Count]);
        var bag = CartPricing.Price(
            [new CartLine(first.Id, 1, 900, placed), new CartLine(second.Id, 2, 250, placed)],
            new[] { (Variant: first, Price: 900m), (Variant: second, Price: 250m) }.ToDictionary(
                sold => sold.Variant.Id,
                sold => new CartOffer(sold.Variant, sold.Price, true, new LineProduct(sold.Variant.ProductId, 1, null, false))),
            threshold: 5);
        var address = AddressDetails.Create(
            null, cairo.Id, "القاهرة", "مدينة نصر", "شارع عباس العقاد", $"{n % 200}", "3", "5", "بجوار المسجد", null).Value;
        var delivery = n % 4 == 0
            ? DeliveryDetails.Create(Name(n + 3), Phone("011", n), customer, address, cairo.Name)
            : DeliveryDetails.Create(customer.FullName, customer.Phone!.Value, customer, address, cairo.Name);
        var name = LocalizedText.Create("فستان سهرة", "Evening dress", Product.MaxNameLength).Value;
        var order = Order.Place(
            new OrderRequest(number, Guid.NewGuid(), null, Language.Ar), customer, delivery.Value,
            CheckoutQuote.For(bag, cairo, null, coupon is null ? null : new CouponCheck(coupon.Code!, coupon, new CouponUsage(0), now)).Value,
            new[] { first, second }.ToDictionary(
                variant => variant.Id, variant => new OrderedProduct(variant.ProductId, variant.Sku!, name, null, "M", null, null, null)),
            placed).Value;

        // The last three days are still open.
        var staff = OrderActor.Admin(admin);
        if (n % 10 == 9)
        {
            Assert.True(order.ChangeStatus(OrderStatus.Cancelled, staff, placed.AddHours(1), CancelReason.NoAnswer).IsSuccess);
        }
        else
        {
            var last = n < PerDay * 3 ? (OrderStatus)((int)OrderStatus.Pending + (n % 4)) : OrderStatus.Delivered;
            for (var step = OrderStatus.Confirmed; step <= last; step++)
            {
                Assert.True(order.ChangeStatus(step, staff, placed.AddHours((int)step)).IsSuccess);
            }
        }

        return order;
    }

    internal static string Name(int n) => $"{FirstNames[n % FirstNames.Length]} {LastNames[n / 3 % LastNames.Length]} {LastNames[n / 40 % LastNames.Length]}";

    private static IEnumerable<int> Batches(int count) => Enumerable.Range(0, count / Batch).Select(batch => batch * Batch);
}
