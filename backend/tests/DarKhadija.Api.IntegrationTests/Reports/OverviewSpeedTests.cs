using System.Diagnostics;
using System.Globalization;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Api.IntegrationTests.Orders;
using DarKhadija.Api.IntegrationTests.Reviews;
using DarKhadija.Api.IntegrationTests.Search;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Reports;

/// <summary>
/// T069: SC-001 and SC-003 of 015, in a shop with 20,000 products, a year of 50,000 orders with returns and coupons,
/// 50,000 customers, 10,000 reviews, 5,000 messages and 100,000 searches. Filling it takes minutes, so it runs only with
/// OVERVIEW_SPEED=1, and alone.
/// </summary>
public sealed class OverviewSpeedTests(Backing backing, ITestOutputHelper output)
{
    private const int Customers = 50_000;
    private const int Orders = 50_000;
    private const int Messages = 5_000;
    private const int Searches = 100_000;
    private const int Batch = 500;
    private const int Times = 20;
    private const double Limit = 1000;

    /// <summary>50,000 orders this far apart are a year of them, 137 a day.</summary>
    private const double MinutesApart = 10.5;

    /// <summary>The newest orders, of less than four days, are still open.</summary>
    private const int Open = 500;

    private static readonly string[] Wanted = ["فستان سهرة", "عباية سوداء", "طرحة شيفون", "بلوزة قطن", "جيبة طويلة", "evening dress", "abaya"];

    private static readonly ParallelOptions AFewAtATime = new() { MaxDegreeOfParallelism = 4 };

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task The_overview_the_customers_and_the_reports_are_quick_with_50000_orders_and_customers()
    {
        Assert.SkipUnless(Environment.GetEnvironmentVariable("OVERVIEW_SPEED") == "1", "Set OVERVIEW_SPEED=1 to measure.");
        await using var shop = await OrderSetup.StartAsync(backing);
        await FillAsync(shop);
        var today = CairoTime.DateAt(shop.Api.Clock.UtcNow);
        var year = Days(today.AddDays(1 - 366), today);

        var month95 = await OpenOverviewAsync(shop.Owner, "30 days", "period=Last30", Days(today.AddDays(-29), today));
        var year95 = await OpenOverviewAsync(shop.Owner, "366 days", $"period=Custom&{year}", year);
        var customers95 = await ListCustomersAsync(shop.Owner, today);
        var reports95 = await ReadReportsAsync(shop.Owner, $"period=Custom&{year}");

        Assert.InRange(month95, 0, Limit); // SC-001
        Assert.InRange(year95, 0, Limit);
        Assert.InRange(customers95, 0, Limit); // SC-003
        Assert.InRange(reports95, 0, Limit);
    }

    private static string Days(DateOnly from, DateOnly to) =>
        string.Create(CultureInfo.InvariantCulture, $"from={from:yyyy-MM-dd}&to={to:yyyy-MM-dd}");

    /// <summary>What the page asks for when the Owner opens it, all at the same time. It is ready with the last answer.</summary>
    private async Task<double> OpenOverviewAsync(Browser owner, string what, string period, string days)
    {
        var requests = new Dictionary<string, Func<Task<Answer>>>
        {
            ["orders"] = () => owner.GetAsync($"/overview/orders?{period}"),
            ["sales"] = () => owner.GetAsync($"/overview/sales?{period}"),
            ["top lists"] = () => owner.GetAsync($"/overview/top?{period}"),
            ["order counts"] = () => owner.GetAsync("/orders/counts"),
            ["late orders"] = () => owner.PostAsync("/orders/search", new { late = true, page = 1, pageSize = 3 }),
            ["low stock"] = () => owner.GetAsync("/stock/low?page=1&pageSize=4"),
            ["reviews waiting"] = () => owner.GetAsync("/reviews?status=Pending&withComment=true&page=1&pageSize=2"),
            ["review counts"] = () => owner.GetAsync("/reviews/counts"),
            ["new messages"] = () => owner.PostAsync("/messages/search", new { status = "New", page = 1, pageSize = 2 }),
            ["message counts"] = () => owner.GetAsync("/messages/counts"),
            ["searches"] = () => owner.GetAsync($"/insights/search?{days}"),
            ["settings"] = () => owner.GetAsync("/settings"),
        };
        var each = requests.Keys.ToDictionary(name => name, _ => new List<double>());
        List<double> pages = [];
        for (var time = 0; time < Times; time++)
        {
            var took = await Task.WhenAll(requests.Select(async request => (request.Key, Took: await Speed.TimeAsync(request.Value))));
            pages.Add(took.Max(request => request.Took));
            foreach (var (name, milliseconds) in took)
            {
                each[name].Add(milliseconds);
            }
        }

        foreach (var (name, times) in each)
        {
            output.Report($"  {what}, {name}", times);
        }

        return output.Report($"the overview of {what}, everything at once", pages);
    }

    /// <summary>Gives the slowest 95th percentile of the sorts back.</summary>
    private async Task<double> ListCustomersAsync(Browser owner, DateOnly today)
    {
        var filters = new Dictionary<string, object>[]
        {
            new(),
            new() { ["q"] = "0120001234" },
            new() { ["q"] = "34567" },
            new() { ["q"] = "منى أحمد" },
            new() { ["gender"] = "Male" },
            new() { ["ageFrom"] = 20, ["ageTo"] = 30 },
            new() { ["hasOrders"] = true },
            new() { ["hasOrders"] = false },
            new() { ["isBlocked"] = true },
            new() { ["registeredFrom"] = Day(today.AddDays(-90)), ["registeredTo"] = Day(today) },
            new() { ["q"] = "سارة", ["gender"] = "Female", ["ageFrom"] = 25, ["hasOrders"] = true, ["isBlocked"] = false },
        };
        var slowest = 0d;
        foreach (var sort in new[] { "Newest", "Name", "MostOrders", "MostSpent", "LastOrder" })
        {
            List<double> times = [];
            foreach (var filter in filters)
            {
                foreach (var page in new[] { 1, 2, 40 })
                {
                    var body = new Dictionary<string, object>(filter) { ["sort"] = sort, ["page"] = page, ["pageSize"] = 24 };
                    times.Add(await Speed.TimeAsync(() => owner.PostAsync("/customers/list", body)));
                }
            }

            slowest = Math.Max(slowest, output.Report($"the customers list by {sort}, every filter", times));
        }

        return slowest;
    }

    private static string Day(DateOnly day) => day.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    /// <summary>Gives the slowest 95th percentile of the reports back.</summary>
    private async Task<double> ReadReportsAsync(Browser owner, string period)
    {
        var slowest = 0d;
        foreach (var report in new[]
        {
            "sales?groupBy=Day&", "sales?groupBy=Week&", "sales?groupBy=Month&", "categories?", "products?", "governorates?", "coupons?", "cancellations?",
        })
        {
            List<double> times = [];
            for (var time = 1; time <= Times; time++)
            {
                var page = report == "products?" ? $"&page={time}" : "";
                times.Add(await Speed.TimeAsync(() => owner.GetAsync($"/reports/{report}{period}{page}")));
            }

            slowest = Math.Max(slowest, output.Report($"the report {report.TrimEnd('?', '&')} of 366 days", times));
        }

        return slowest;
    }

    private async Task FillAsync(OrderSetup shop)
    {
        var start = Stopwatch.GetTimestamp();
        var api = shop.Api;
        await SearchSpeedTests.FillAsync(api, shop.Owner);
        await api.WithDbAsync(db => db.ProductVariants.Where(variant => variant.Sku == null)
            .ExecuteUpdateAsync(set => set.SetProperty(variant => variant.Sku, variant => "SPEED-" + variant.Id), Token));
        var admin = await api.WithDbAsync(db => db.AdminUsers.Select(found => found.Id).FirstAsync(Token));
        var now = api.Clock.UtcNow;
        await InBatchesAsync(api, Customers, (db, n) =>
        {
            var registered = now.AddMinutes(-n * MinutesApart);
            db.Entry(db.Customers.Add(MakeCustomer(n, admin, registered)).Entity)
                .Property(customer => customer.CreatedAt).CurrentValue = registered;
        });
        await InBatchesAsync(api, Searches, (db, n) => db.SearchLogs.Add(SearchLog.Create(
            $"{Wanted[n % Wanted.Length]} {n * 7 % 3_000}", n % 9 == 0 ? 0 : n % 60, n % 4 == 0 ? Language.En : Language.Ar,
            now.AddMinutes(-n * MinutesApart / 2))!));
        await InBatchesAsync(api, Messages, (db, n) => db.ContactMessages.Add(MakeMessage(n, admin, now.AddMinutes(-n * 100))));
        await FillOrdersAsync(shop, admin, now);
        await ReviewSpeedTests.FillReviewsAsync(api);

        Assert.Equal(Orders, await api.WithDbAsync(db => db.Orders.CountAsync(Token)));
        Assert.Equal(Customers, await api.WithDbAsync(db => db.Customers.CountAsync(Token)));
        output.WriteLine($"filled in {Stopwatch.GetElapsedTime(start).TotalSeconds:0} s");
    }

    /// <summary>Makes this many rows, without what the API does around a change.</summary>
    private static async Task InBatchesAsync(AdminApi api, int count, Action<AppDbContext, int> add, Func<AppDbContext, Task>? then = null)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(api.ConnectionString, sql => sql.EnableRetryOnFailure()).Options;
        await Parallel.ForEachAsync(Enumerable.Range(0, count / Batch).Select(batch => batch * Batch), AFewAtATime, async (from, token) =>
        {
            await using var db = new AppDbContext(options);
            db.ChangeTracker.AutoDetectChangesEnabled = false;
            for (var n = from; n < from + Batch; n++)
            {
                add(db, n);
            }

            await db.SaveChangesAsync(token);
            if (then is not null)
            {
                await then(db);
            }
        });
    }

    /// <summary>One in twenty is a man, and one in 500 is blocked.</summary>
    private static Customer MakeCustomer(int n, int admin, DateTime registered)
    {
        var born = new DateOnly(1960, 1, 1).AddDays(n * 13 % 17_000);
        var customer = Customer.Register(
            PhoneNumber.CreateEgyptianMobile(CheckoutSpeedTests.Phone("012", n)).Value,
            CustomerDetails.Create(
                CheckoutSpeedTests.Name(n), born, n % 20 == 0 ? Gender.Male : Gender.Female, null, CairoTime.DateAt(registered)).Value,
            Language.Ar, new Agreement(IsNeeded: false, IsGiven: false), registered).Value;
        Assert.True(n % 500 != 3 || customer.Block("طلبات وهمية متكررة", admin, registered.AddDays(1)).IsSuccess);
        return customer;
    }

    /// <summary>The newest 40 wait for an answer.</summary>
    private static ContactMessage MakeMessage(int n, int admin, DateTime sent)
    {
        var message = ContactMessage.Send(
            Guid.NewGuid(), null, ContactText.Create(CheckoutSpeedTests.Name(n), "هل الفستان متوفر بمقاس أكبر؟", null).Value,
            PhoneNumber.CreateEgyptianMobile(CheckoutSpeedTests.Phone("010", n)).Value, ContactMessageType.Inquiry, Language.Ar,
            isChecked: true, hasBrandEmail: false, sent);
        var status = n % 3 == 0 ? ContactMessageStatus.Closed : ContactMessageStatus.Replied;
        Assert.True(n < 40 || message.SetStatus(status, admin, sent.AddHours(5)).IsSuccess);
        return message;
    }

    /// <summary>
    /// Orders of a year to all 27 governorates: one in five with a coupon, one in ten cancelled, one in twelve with a line
    /// that came back, one in fifty refused at the door.
    /// </summary>
    private static async Task FillOrdersAsync(OrderSetup shop, int admin, DateTime now)
    {
        var api = shop.Api;
        var governorates = await api.SaveAsync(async db =>
        {
            var all = await db.Governorates.OrderBy(governorate => governorate.Id).ToListAsync(Token);
            all.ForEach(governorate => Assert.True(governorate.Change(Money.Create(50 + governorate.Id).Value, 1, 5, isActive: true).IsSuccess));
            await db.SaveChangesAsync(Token);
            return all;
        });
        var terms = api.Terms() with { StartsAt = now.AddYears(-2) };
        List<Coupon> coupons = [];
        for (var n = 0; n < 20; n++)
        {
            var coupon = Coupon.Create((n % 4) switch
            {
                0 => terms with { Type = CouponType.FixedAmount, Value = 100 },
                1 => terms with { Type = CouponType.FreeShipping, Value = null },
                _ => terms with { Value = 5 + n },
            }, $"SPEED{n:00}", now).Value;
            await api.SaveCouponAsync(coupon);
            coupons.Add(coupon);
        }

        var customers = await api.WithDbAsync(db => db.Customers.AsNoTracking().OrderBy(customer => customer.Id).ToListAsync(Token));

        // Of thousands of products. Each piece has enough in stock for its line.
        var variants = await api.WithDbAsync(db => db.ProductVariants.AsNoTracking()
            .Where(variant => variant.StockQuantity > 3 && variant.Id % 7 == 0).OrderBy(variant => variant.Id).Take(5_000).ToListAsync(Token));
        await InBatchesAsync(
            api, Orders,
            (db, n) =>
            {
                // A third of the orders is of 2,000 regulars; 20,000 customers have never ordered.
                var customer = customers[n % 3 == 0 ? n * 7 % 2_000 : n * 7 % 30_000];
                db.Orders.Add(MakeOrder(
                    n, customer, governorates[n * 5 % governorates.Count], variants, n % 5 == 0 ? coupons[n / 5 % coupons.Count] : null, admin,
                    now.AddMinutes((-n * MinutesApart) - 1)));
            },
            async db =>
            {
                foreach (var order in db.Orders.Local.Where(order => order.PlacedAt < now.AddDays(-10)))
                {
                    if (order.Status is OrderStatus.Shipped)
                    {
                        Back(order, [.. order.Items.Select(item => item.Id)]);
                    }
                    else if (order.Status is OrderStatus.Delivered && order.Id % 12 == 0)
                    {
                        Back(order, [order.Items[0].Id]);
                    }
                }

                db.ChangeTracker.DetectChanges();
                await db.SaveChangesAsync(Token);
            });

        void Back(Order order, int[] lines) => Assert.True(order.ReturnLines(
            [.. lines.Select(line => new ReturnedLine(line, Restock: true))], OrderActor.Admin(admin), order.PlacedAt.AddDays(8)).IsSuccess);
    }

    /// <summary>One to three lines.</summary>
    private static Order MakeOrder(
        int n, Customer customer, Governorate governorate, List<ProductVariant> variants, Coupon? coupon, int admin, DateTime placed)
    {
        var lines = Enumerable.Range(0, 1 + (n % 3)).Select(line =>
        {
            var variant = variants[((n * 11) + (line * 101)) % variants.Count];
            return (Variant: variant, Quantity: 1 + ((n + line) % 2), Price: 250m + (variant.ProductId % 40 * 50));
        }).ToList();
        var bag = CartPricing.Price(
            [.. lines.Select(line => new CartLine(line.Variant.Id, line.Quantity, line.Price, placed))],
            lines.ToDictionary(
                line => line.Variant.Id,
                line => new CartOffer(line.Variant, line.Price, true, new LineProduct(line.Variant.ProductId, 1, null, false))),
            threshold: 5);
        var address = AddressDetails.Create(null, governorate.Id, "المدينة", null, "شارع عباس العقاد", $"{n % 200}", null, null, null, null).Value;
        var name = LocalizedText.Create("فستان سهرة", "Evening dress", Product.MaxNameLength).Value;
        var number = string.Create(CultureInfo.InvariantCulture, $"DK-{CairoTime.DateAt(placed):yyMMdd}-{n % 10_000:0000}");
        var order = Order.Place(
            new OrderRequest(number, Guid.NewGuid(), null, Language.Ar), customer,
            DeliveryDetails.Create(customer.FullName, customer.Phone!.Value, customer, address, governorate.Name).Value,
            CheckoutQuote.For(bag, governorate, null, coupon is null ? null : new CouponCheck(coupon.Code!, coupon, new CouponUsage(0), placed)).Value,
            lines.ToDictionary(
                line => line.Variant.Id,
                line => new OrderedProduct(line.Variant.ProductId, line.Variant.Sku!, name, null, "M", null, null, line.Price * 0.4m)),
            placed).Value;

        var staff = OrderActor.Admin(admin);
        if (n % 10 == 9)
        {
            var reason = Enum.GetValues<CancelReason>()[n / 10 % Enum.GetValues<CancelReason>().Length];
            var actor = CancelReasons.For(OrderActorType.Customer).Contains(reason) ? OrderActor.Customer : staff;
            Assert.True(order.ChangeStatus(OrderStatus.Cancelled, actor, placed.AddHours(1), reason).IsSuccess);
            return order;
        }

        // Those that stay shipped for long are refused at the door.
        var last = n < Open ? (OrderStatus)((int)OrderStatus.Pending + (n % 4)) : n % 50 == 8 ? OrderStatus.Shipped : OrderStatus.Delivered;
        for (var step = OrderStatus.Confirmed; step <= last; step++)
        {
            Assert.True(order.ChangeStatus(step, staff, placed.AddHours(14 * (int)step)).IsSuccess);
        }

        return order;
    }
}
