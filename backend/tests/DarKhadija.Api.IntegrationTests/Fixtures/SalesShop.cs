using System.Globalization;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>
/// A shop that has sold for 14 months, until 15 December 2026 at 10:30 in Cairo (015): orders of every status with
/// returns, coupons and delivery fees, a deleted and a moved product, a deleted customer, and orders right before and
/// after midnight. All tests of a class share it, so none of them may change it.
/// </summary>
public sealed class SalesShop(Backing backing) : IAsyncLifetime
{
    private readonly List<Sale> _sales = [];

    internal OrderSetup Shop { get; private set; } = null!;

    internal AdminApi Api => Shop.Api;

    internal Browser Owner => Shop.Owner;

    /// <summary>Every order with its lines as it is saved, the oldest first.</summary>
    internal IReadOnlyList<Order> Orders { get; private set; } = null!;

    internal IReadOnlyList<Customer> Customers { get; private set; } = null!;

    /// <summary>In the subcategory "Evening" of "Dresses".</summary>
    internal (int Product, int Variant) Dress { get; private set; }

    internal (int Product, int Variant) Abaya { get; private set; }

    /// <summary>Sold as one of the dresses, and moved to the category "Scarves" since.</summary>
    internal (int Product, int Variant) Scarf { get; private set; }

    /// <summary>Deleted after it was sold.</summary>
    internal (int Product, int Variant) Coat { get; private set; }

    internal (int Product, int Variant) Skirt { get; private set; }

    internal (int Product, int Variant) Blouse { get; private set; }

    internal (int Product, int Variant) Shawl { get; private set; }

    internal int DressesId => Shop.Catalog.CategoryId;

    internal int EveningId { get; private set; }

    internal int ScarvesId { get; private set; }

    /// <summary>Bought most of what the shop sold.</summary>
    internal int Mona { get; private set; }

    internal int Sara { get; private set; }

    /// <summary>Deleted her account. Her orders still count.</summary>
    internal int Nour { get; private set; }

    /// <summary>The ids of the coupons by their code, and of the batch by its prefix.</summary>
    internal IReadOnlyDictionary<string, int> Coupons { get; private set; } = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>
    /// The moment at which a clock in Cairo shows this. Worked out here once more, so that a mistake in
    /// <c>CairoTime</c> does not hide itself. Not for April and the last days of October, when the clock changes.
    /// </summary>
    internal static DateTime Cairo(string clock)
    {
        var time = DateTime.ParseExact(clock, "yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture);
        var isSummer = time.Month is >= 5 and <= 9 || time is { Month: 10, Day: < 29 };
        return DateTime.SpecifyKind(time.AddHours(isSummer ? -3 : -2), DateTimeKind.Utc);
    }

    /// <summary>What was paid for the lines that were kept, added up line by line.</summary>
    internal static decimal Kept(IEnumerable<Order> orders) =>
        orders.SelectMany(order => order.Items).Where(item => item.ReturnedAt is null).Sum(item => item.LineTotal - item.Discount);

    internal IReadOnlyList<Order> Delivered(DateTime from, DateTime to) =>
        [.. Orders.Where(order => order.Status is OrderStatus.Delivered && order.DeliveredAt >= from && order.DeliveredAt < to)];

    internal IReadOnlyList<Order> Expected(DateTime from, DateTime to) =>
        [.. Orders.Where(order => order.Status is OrderStatus.Confirmed or OrderStatus.Preparing or OrderStatus.Shipped
            && order.PlacedAt >= from && order.PlacedAt < to)];

    public async ValueTask InitializeAsync()
    {
        Shop = await OrderSetup.StartAsync(backing);
        await AddProductsAsync();
        await AddCustomersAsync();
        await AddCouponsAsync();
        AddDecember();
        AddEarlier();
        foreach (var sale in _sales)
        {
            await Api.SellAsync(sale);
        }

        await ChangeSinceAsync();
        Orders = await Shop.OrdersAsync();
        Customers = await Api.WithDbAsync(db => db.Customers.AsNoTracking().OrderBy(customer => customer.Id).ToListAsync(Token));
    }

    public ValueTask DisposeAsync() => Shop.DisposeAsync();

    private async Task AddProductsAsync()
    {
        EveningId = CatalogSetup.Id((await Owner.PostAsync("/categories", new CategoryBody("سهرة", "Evening", ParentId: DressesId))).Ok().Json);
        ScarvesId = CatalogSetup.Id((await Owner.PostAsync("/categories", new CategoryBody("طرح", "Scarves"))).Ok().Json);
        Dress = await Shop.Catalog.StockedAsync(8, "Evening dress");
        Abaya = await Shop.Catalog.StockedAsync(8, "Abaya");
        Scarf = await Shop.Catalog.StockedAsync(8, "Silk scarf");
        Coat = await Shop.Catalog.StockedAsync(8, "Coat");
        Skirt = await Shop.Catalog.StockedAsync(8, "Skirt");
        Blouse = await Shop.Catalog.StockedAsync(8, "Blouse");
        Shawl = await Shop.Catalog.StockedAsync(8, "Shawl");
        await MoveAsync(Dress.Product, EveningId);
    }

    private async Task AddCustomersAsync()
    {
        Mona = await Api.CustomerAsync("01012345678", registeredAt: Cairo("2025-10-01 12:00"));
        Nour = await Api.CustomerAsync("01112345678", "Nour Samir", Cairo("2026-07-10 00:00"));
        Sara = await Api.CustomerAsync("01212345678", "Sara Ali", Cairo("2026-11-15 10:29"));
        foreach (var (phone, name, registeredAt) in new[]
        {
            ("01512345678", "Amal Fathy", "2025-12-31 23:59"),
            ("01012345671", "Dina Adel", "2026-11-15 10:30"),
            ("01012345672", "Reem Hany", "2026-11-30 23:59"),
            ("01012345673", "Hana Karim", "2026-12-01 00:00"),
            ("01012345674", "Laila Omar", "2026-12-08 10:29"),
            ("01012345675", "Salma Nabil", "2026-12-14 10:29"),
            ("01012345676", "Yasmin Said", "2026-12-14 10:30"),
            ("01012345677", "Hoda Maher", "2026-12-15 00:00"),
        })
        {
            await Api.CustomerAsync(phone, name, Cairo(registeredAt));
        }
    }

    private async Task AddCouponsAsync()
    {
        var terms = Api.Terms() with { StartsAt = Cairo("2025-10-01 00:00") };
        var batch = Coupon.CreateBatch(terms with { Value = 50 }, "VIP", 10, Api.Clock.UtcNow).Value;
        Coupons = new Dictionary<string, int>
        {
            ["SALE20"] = await Api.SaveCouponAsync(terms, "SALE20"),
            ["MINUS100"] = await Api.SaveCouponAsync(terms with { Type = CouponType.FixedAmount, Value = 100 }, "MINUS100"),
            ["SHIPFREE"] = await Api.SaveCouponAsync(terms with { Type = CouponType.FreeShipping, Value = null }, "SHIPFREE"),
            ["SPRING10"] = await Api.SaveCouponAsync(terms with { Value = 10 }, "SPRING10"),
            ["SPRING15"] = await Api.SaveCouponAsync(terms with { Value = 15 }, "SPRING15"),
            ["ONTHEWAY"] = await Api.SaveCouponAsync(terms, "ONTHEWAY"),
            ["VIP"] = await Api.SaveCouponAsync(batch),
        };
        BatchCodes = [.. batch.Codes.Select(code => code.Code)];
    }

    private IReadOnlyList<string> BatchCodes { get; set; } = [];

    /// <summary>What the tests write down by hand. "Now" is the 15th at 10:30.</summary>
    private void AddDecember()
    {
        // Today: 4 placed, 2 delivered for 3,400, 700 expected.
        Add(Mona, "2026-12-15 00:00", OrderStatus.Pending, (Dress.Variant, 1, 1000));
        Add(Sara, "2026-12-15 09:00", OrderStatus.Pending, (Skirt.Variant, 1, 500));
        Add(Mona, "2026-12-15 08:00", OrderStatus.Confirmed, (Skirt.Variant, 1, 700));
        Add(Sara, "2026-12-15 09:30", OrderStatus.Cancelled, (Dress.Variant, 1, 1000));
        Deliver(Mona, "2026-12-12 12:00", "2026-12-15 00:00", (Dress.Variant, 2, 1000), (Scarf.Variant, 1, 200));
        Deliver(Sara, "2026-12-13 10:00", "2026-12-15 10:00", "SALE20", (Abaya.Variant, 1, 1500)); // 1,200 after the coupon.

        // Yesterday until 10:30: 2 placed, 1 delivered for 900. The rest came later that day.
        Deliver(Mona, "2026-12-14 09:00", "2026-12-14 10:29", (Dress.Variant, 1, 900));
        Add(Sara, "2026-12-14 10:29", OrderStatus.Shipped, (Dress.Variant, 1, 650));
        Deliver(Mona, "2026-12-14 10:30", "2026-12-14 20:00", "MINUS100", (Blouse.Variant, 1, 400));
        Add(Sara, "2026-12-14 23:59", OrderStatus.Pending, (Blouse.Variant, 1, 400));

        // The week before.
        Deliver(Mona, "2026-12-08 10:00", "2026-12-09 00:00", (Coat.Variant, 1, 2000), (Scarf.Variant, 1, 200));
        Return("2026-12-13 12:00", Scarf.Variant);
        Deliver(Sara, "2026-12-02 09:00", "2026-12-08 10:29", (Skirt.Variant, 1, 500));
        Deliver(Sara, "2026-12-02 11:00", "2026-12-08 10:30", (Skirt.Variant, 1, 450));
        Deliver(Mona, "2026-12-05 11:00", "2026-12-07 11:00", "SHIPFREE", (Dress.Variant, 1, 800));
        _sales[^1] = _sales[^1] with { Governorate = Shop.Giza };
        Add(Mona, "2026-12-06 11:00", OrderStatus.Shipped, (Abaya.Variant, 1, 1500)); // Refused at the door as a whole.
        Return("2026-12-08 12:00", Abaya.Variant);
        Add(Sara, "2026-12-06 12:00", OrderStatus.Shipped, (Abaya.Variant, 1, 1500), (Shawl.Variant, 2, 150)); // And in part.
        Return("2026-12-10 12:00", Abaya.Variant);
        Add(Mona, "2026-12-07 11:00", OrderStatus.Preparing, "ONTHEWAY", (Dress.Variant, 1, 1000));
        Deliver(Mona, "2026-12-03 11:00", "2026-12-04 11:00", BatchCodes[0], (Dress.Variant, 1, 1000));
        Deliver(Sara, "2026-12-03 12:00", "2026-12-04 12:00", BatchCodes[1], (Dress.Variant, 1, 1000));

        // Both ends of this month and of the same days of the last one.
        Deliver(Mona, "2026-11-30 23:59", "2026-11-30 23:59", (Shawl.Variant, 1, 150));
        Deliver(Mona, "2026-12-01 00:00", "2026-12-01 00:00", (Shawl.Variant, 1, 150));
        Deliver(Mona, "2026-10-31 23:59", "2026-10-31 23:59", (Shawl.Variant, 1, 150));
        Deliver(Mona, "2026-11-01 00:00", "2026-11-01 00:00", (Shawl.Variant, 3, 150));
        Deliver(Sara, "2026-11-15 10:29", "2026-11-15 10:29", (Shawl.Variant, 1, 150));
        Deliver(Sara, "2026-11-15 10:30", "2026-11-15 10:30", (Shawl.Variant, 1, 150));
    }

    private void AddEarlier()
    {
        // A day in summer and one in winter: only the middle two of the four are in it.
        foreach (var (before, day, after) in new[] { ("2026-07-09", "2026-07-10", "2026-07-11"), ("2026-01-09", "2026-01-10", "2026-01-11") })
        {
            Deliver(Nour, $"{before} 23:59", $"{before} 23:59", (Dress.Variant, 1, 1001));
            Deliver(Nour, $"{day} 00:00", $"{day} 00:00", (Dress.Variant, 1, 1010));
            Deliver(Nour, $"{day} 23:59", $"{day} 23:59", (Dress.Variant, 1, 1100));
            Deliver(Nour, $"{after} 00:00", $"{after} 00:00", (Dress.Variant, 1, 2000));
        }

        // Every month since October 2025 the same five orders.
        (int Variant, int Quantity, decimal Price)[] goods =
            [(Dress.Variant, 1, 1000), (Abaya.Variant, 1, 1500), (Coat.Variant, 1, 2000), (Skirt.Variant, 2, 500), (Blouse.Variant, 1, 400)];
        CancelReason[] reasons = [CancelReason.ChangedMind, CancelReason.TakesTooLong, CancelReason.NoAnswer, CancelReason.OutOfStock];
        for (var month = 0; month < 14; month++)
        {
            var name = new DateOnly(2025, 10, 1).AddMonths(month).ToString("yyyy-MM", CultureInfo.InvariantCulture);
            Deliver(Mona, $"{name}-05 12:00", $"{name}-08 15:00", goods[month % 5], (Scarf.Variant, 1, 199.50m));
            Deliver(Mona, $"{name}-10 12:00", $"{name}-12 15:00", month % 2 == 0 ? "SPRING10" : "SPRING15", goods[(month + 1) % 5]);
            _sales[^1] = _sales[^1] with { Governorate = Shop.Giza };
            Deliver(Mona, $"{name}-12 12:00", $"{name}-14 15:00", (Skirt.Variant, 1, 500), (Blouse.Variant, 1, 400));
            Return($"{name}-20 12:00", month % 3 == 0 ? [Skirt.Variant, Blouse.Variant] : [Blouse.Variant]);
            Add(Mona, $"{name}-15 12:00", OrderStatus.Cancelled, goods[(month + 2) % 5]);
            _sales[^1] = _sales[^1] with { CancelReason = reasons[month % 4] };
            Add(Mona, $"{name}-20 12:00", OrderStatus.Shipped, goods[(month + 3) % 5]);
        }
    }

    /// <summary>What happened after the last sale.</summary>
    private async Task ChangeSinceAsync()
    {
        await MoveAsync(Scarf.Product, ScarvesId);
        (await Owner.DeleteAsync($"/products/{Coat.Product}")).Ok();
        await Api.SaveAsync(async db =>
        {
            foreach (var order in await db.Orders.Include(order => order.History).Where(order => order.CustomerId == Nour).ToListAsync(Token))
            {
                Assert.True(order.Erase(Api.Clock.UtcNow).IsSuccess);
            }

            (await db.Customers.SingleAsync(customer => customer.Id == Nour, Token)).Delete(Api.Clock.UtcNow);
            return await db.SaveChangesAsync(Token);
        });
    }

    private async Task MoveAsync(int product, int category)
    {
        var moved = (await Owner.PostAsync("/products/bulk", new { ids = new[] { product }, action = "Move", categoryId = category })).Ok();
        Assert.Single(moved.Json.GetProperty("updated").EnumerateArray());
    }

    private void Add(int customer, string placedAt, OrderStatus status, params (int Variant, int Quantity, decimal Price)[] lines) =>
        _sales.Add(new Sale(customer, Shop.Cairo, Cairo(placedAt), status, lines));

    private void Add(int customer, string placedAt, OrderStatus status, string coupon, params (int Variant, int Quantity, decimal Price)[] lines) =>
        _sales.Add(new Sale(customer, Shop.Cairo, Cairo(placedAt), status, lines) { Coupon = coupon });

    private void Deliver(int customer, string placedAt, string deliveredAt, params (int Variant, int Quantity, decimal Price)[] lines) =>
        _sales.Add(new Sale(customer, Shop.Cairo, Cairo(placedAt), OrderStatus.Delivered, lines) { DeliveredAt = Cairo(deliveredAt) });

    private void Deliver(
        int customer, string placedAt, string deliveredAt, string coupon, params (int Variant, int Quantity, decimal Price)[] lines) =>
        _sales.Add(new Sale(customer, Shop.Cairo, Cairo(placedAt), OrderStatus.Delivered, lines) { DeliveredAt = Cairo(deliveredAt), Coupon = coupon });

    /// <summary>Of the last sale.</summary>
    private void Return(string at, params int[] variants) =>
        _sales[^1] = _sales[^1] with { Returned = variants, ReturnedAt = Cairo(at) };
}
