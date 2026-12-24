using System.Collections.Concurrent;
using System.Diagnostics;
using System.Globalization;
using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Api.IntegrationTests.Orders;
using DarKhadija.Api.IntegrationTests.Search;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Promotions;

/// <summary>
/// T056: SC-002 and SC-003 of 012, in a shop with 20,000 products and a coupon that 50,000 orders have. Filling it takes minutes,
/// so it runs only with COUPON_SPEED=1, and alone. Nothing about a coupon is cached: every request counts its uses again.
/// </summary>
public sealed class CouponSpeedTests(Backing backing, ITestOutputHelper output)
{
    private const string Code = "EID20";
    private const int Uses = 50_000;

    /// <summary>With one in ten cancelled there are a few uses more than <see cref="Uses"/>.</summary>
    private const int Orders = 56_000;

    private const int Shoppers = 20;
    private const int Times = 10;
    private const int AtOnce = 10;
    private const int Buyers = 100;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_code_is_applied_quickly_with_50000_uses_and_the_last_use_is_given_once()
    {
        Assert.SkipUnless(Environment.GetEnvironmentVariable("COUPON_SPEED") == "1", "Set COUPON_SPEED=1 to measure.");
        await using var shop = await OrderSetup.StartAsync(backing, new()
        {
            ["Otp:AttemptsPer10Minutes"] = "10000",
            ["Checkout:AttemptsPer10Minutes"] = "10000",
        });
        var filling = Stopwatch.GetTimestamp();
        await SearchSpeedTests.FillAsync(shop.Api, shop.Owner);

        // The dashboard names every variant after its product is saved. These were written straight away.
        await shop.Api.WithDbAsync(db => db.ProductVariants.Where(variant => variant.Sku == null)
            .ExecuteUpdateAsync(set => set.SetProperty(variant => variant.Sku, variant => "SPEED-" + variant.Id), Token));

        // Guests and customers with the largest bag there is, each with other pieces.
        var bags = await Speed.BagsAsync(shop.Api, Shoppers * 2, CartLimits.MaxLines);
        List<Shopper> guests = [];
        foreach (var bag in bags.Take(Shoppers))
        {
            var guest = new Shopper(shop.Api);
            await PutAsync(guest, bag);
            guests.Add(guest);
        }

        List<Buyer> customers = [];
        foreach (var bag in bags.Skip(Shoppers))
        {
            customers.Add(await shop.BuyerAsync(Phone(customers.Count), [.. bag.Select(variant => (variant, 1))]));
        }

        // It has every rule that asks the database something.
        var coupon = await SaveUsedCouponAsync(shop);
        output.WriteLine($"filled in {Stopwatch.GetElapsedTime(filling).TotalSeconds:0} s");
        output.WriteLine($"first code of all: {await Speed.TimeAsync(() => guests[0].ApplyCouponAsync(Code)):0} ms");

        var guest95 = output.Report("a guest applies the code", await ApplyAsync(guests));
        var customer95 = output.Report("a customer applies the code", await ApplyAsync([.. customers.Select(buyer => buyer.Shopper)]));

        // Without a limit: the calls, the API and the database share one computer, so this says more about it than about a shopper's wait.
        List<Shopper> everybody = [.. guests, .. customers.Select(buyer => buyer.Shopper)];
        output.Report($"applying the code, {AtOnce} at a time, just started", await ApplyTogetherAsync(everybody));
        output.Report($"applying the code, {AtOnce} at a time, a moment later", await ApplyTogetherAsync(everybody));

        List<double> reading = [], quoting = [], ordering = [];
        foreach (var buyer in customers)
        {
            for (var read = 0; read < Times; read++)
            {
                reading.Add(await Speed.TimeAsync(() => buyer.Shopper.BagAsync()));
                quoting.Add(await Speed.TimeAsync(() => Buyer.QuoteAsync(buyer.Shopper, shop.Cairo)));
            }

            var seen = await buyer.SeenAsync(shop.Cairo);
            ordering.Add(await CheckoutSpeedTests.TimeOrderAsync(buyer, seen));
        }

        output.Report("reading the bag with the code", reading);
        output.Report("the quote with the code", quoting);
        var order95 = output.Report("placing the order with the code", ordering);
        Assert.Equal(Shoppers, (await shop.Api.WithDbAsync(db => db.Orders
            .Where(order => order.CouponId == coupon).OrderByDescending(order => order.Id).Take(Shoppers)
            .Select(order => order.Discount).ToListAsync(Token))).Count(discount => discount == 300));

        await DashboardAsync(shop, coupon);
        await RaceAsync(shop);

        Assert.InRange(guest95, 0, 200); // SC-002
        Assert.InRange(customer95, 0, 200);
        Assert.InRange(order95, 0, 500); // SC-003 of 011
    }

    /// <summary>SC-003: a hundred customers with different pieces confirm at the same moment, and the coupon has one use.</summary>
    private async Task RaceAsync(OrderSetup shop)
    {
        var coupon = await shop.Api.SaveCouponAsync(shop.Api.Terms() with { UsageLimit = 1 }, "LAST1");
        var bags = await Speed.BagsAsync(shop.Api, Buyers, 1);
        var ready = new List<(Buyer Buyer, object Seen)>();
        foreach (var bag in bags)
        {
            var buyer = await shop.BuyerAsync(Phone(Shoppers + ready.Count), (bag[0], 1));
            (await buyer.Shopper.ApplyCouponAsync("LAST1")).Ok();
            ready.Add((buyer, await buyer.SeenAsync(shop.Cairo)));
        }

        var start = Stopwatch.GetTimestamp();
        var answers = await Task.WhenAll(ready.Select(next => Task.Run(() => next.Buyer.ConfirmAsync(next.Seen))));
        output.WriteLine($"{answers.Length} buyers for the last use, all answered in {Stopwatch.GetElapsedTime(start).TotalMilliseconds:0} ms");

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.Created);
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.Created),
            answer => answer.Refused(HttpStatusCode.Conflict, "COUPON_USED_UP"));
        Assert.Equal(1, await shop.Api.WithDbAsync(db => db.Orders.CountAsync(order => order.CouponId == coupon, Token)));
    }

    /// <summary>What the staff wait for. The spec sets no limit.</summary>
    private async Task DashboardAsync(OrderSetup shop, int coupon)
    {
        List<double> listing = [], reporting = [], uses = [];
        for (var page = 1; page <= Times; page++)
        {
            var asked = page;
            listing.Add(await Speed.TimeAsync(() => shop.Owner.GetAsync("/coupons?sort=MostUsed")));
            reporting.Add(await Speed.TimeAsync(() => shop.Owner.GetAsync($"/coupons/{coupon}/report")));
            uses.Add(await Speed.TimeAsync(() => shop.Owner.GetAsync($"/coupons/{coupon}/uses?page={asked}")));
        }

        output.Report("the list of coupons, the most used first", listing);
        output.Report("the report of the coupon", reporting);
        output.Report("a page of its uses", uses);
    }

    /// <summary>One coupon for chosen customers and a first order, and the orders that have it already.</summary>
    private static async Task<int> SaveUsedCouponAsync(OrderSetup shop)
    {
        var chosen = await shop.Api.WithDbAsync(db => db.Customers.Select(customer => customer.Id).ToListAsync(Token));
        Assert.Equal(Shoppers, chosen.Count);
        var id = await shop.Api.SaveCouponAsync(shop.Api.Terms() with
        {
            MaxDiscount = 300,
            MinSubtotal = 1000,
            MinItems = 2,
            UsageLimit = Orders * 2,
            PerCustomerLimit = 1,
            FirstOrderOnly = true,
            OnlyChosenCustomers = true,
            CustomerIds = chosen,
        }, Code);
        await CheckoutSpeedTests.FillOrdersAsync(
            shop, Orders, await shop.Api.WithDbAsync(db => db.Coupons.AsNoTracking().SingleAsync(coupon => coupon.Id == id, Token)));
        var report = (await shop.Owner.GetAsync($"/coupons/{id}/report")).Ok().Json;
        Assert.InRange(report.GetProperty("uses").GetInt32(), Uses, Orders);
        return id;
    }

    private static async Task<List<double>> ApplyAsync(IReadOnlyCollection<Shopper> shoppers)
    {
        List<double> times = [];
        foreach (var shopper in shoppers)
        {
            for (var time = 0; time < Times; time++)
            {
                times.Add(await Speed.TimeAsync(() => shopper.ApplyCouponAsync(Code)));
            }
        }

        return times;
    }

    private static async Task<List<double>> ApplyTogetherAsync(IEnumerable<Shopper> shoppers)
    {
        var times = new ConcurrentBag<double>();
        await Parallel.ForEachAsync(
            Enumerable.Repeat(shoppers, Times / 2).SelectMany(all => all),
            new ParallelOptions { MaxDegreeOfParallelism = AtOnce, CancellationToken = Token },
            async (shopper, _) => times.Add(await Speed.TimeAsync(() => shopper.ApplyCouponAsync(Code))));
        return [.. times];
    }

    private static async Task PutAsync(Shopper shopper, IEnumerable<int> bag)
    {
        foreach (var variant in bag)
        {
            (await shopper.AddAsync(variant)).Ok();
        }
    }

    private static string Phone(int number) => string.Create(CultureInfo.InvariantCulture, $"010{number:00000000}");
}
