using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;

namespace DarKhadija.Api.IntegrationTests.Reports;

/// <summary>T016 (015, US1, FR-001): the products and coupons that brought most, counted over delivered orders.</summary>
public sealed class OverviewTopTests(SalesShop shop, Backing backing) : IClassFixture<SalesShop>
{
    private const string Year = "?period=Custom&from=2025-12-16&to=2026-12-15";

    [Fact]
    public async Task This_month_has_these_products_and_coupons()
    {
        var top = await TopAsync(shop.Owner, "?period=ThisMonth");

        Assert.Equal(
            ("2026-12-01", "2026-12-15"),
            (top.GetProperty("range").GetProperty("from").GetString(), top.GetProperty("range").GetProperty("to").GetString()));
        Assert.Equal(
            [
                new Product(shop.Dress.Product, "Evening dress", false, 6, 4700), new Product(shop.Coat.Product, "Coat", true, 1, 2000),
                new Product(shop.Abaya.Product, "Abaya", false, 1, 1200), new Product(shop.Skirt.Product, "Skirt", false, 2, 950),
                new Product(shop.Shawl.Product, "Shawl", false, 3, 450),
            ],
            Products(top));
        Assert.All(top.GetProperty("products").EnumerateArray(), product =>
        {
            Assert.Equal("فستان سهرة", product.GetProperty("nameAr").GetString());
            Assert.Equal(JsonValueKind.Object, product.GetProperty("cover").ValueKind);
        });

        // The free delivery of a parcel to Giza cost the shop 70. A coupon of an order on its way is not here yet.
        Assert.Equal(
            [
                new Used(shop.Coupons["SALE20"], "SALE20", false, 1, 300, 1200), new Used(shop.Coupons["VIP"], "VIP", true, 2, 1000, 1000),
                new Used(shop.Coupons["SHIPFREE"], "SHIPFREE", false, 1, 70, 800), new Used(shop.Coupons["MINUS100"], "MINUS100", false, 1, 100, 300),
            ],
            Coupons(top));
    }

    [Fact]
    public async Task A_year_has_the_first_five_of_what_the_lines_add_up_to()
    {
        var top = await TopAsync(shop.Owner, Year);

        var delivered = shop.Delivered(SalesShop.Cairo("2025-12-16 00:00"), SalesShop.Cairo("2026-12-16 00:00"));
        var products = delivered.SelectMany(order => order.Items).Where(item => item.ReturnedAt is null).GroupBy(item => item.ProductId)
            .Select(lines => (Id: lines.Key, Pieces: lines.Sum(line => line.Quantity), Revenue: lines.Sum(line => line.LineTotal - line.Discount)))
            .OrderByDescending(product => product.Revenue).ToList();
        Assert.Equal(7, products.Count);
        Assert.Equal(products.Take(5), Products(top).Select(product => (product.Id, product.Pieces, product.Revenue)));

        var coupons = delivered.Where(order => order.CouponId is not null).GroupBy(order => order.CouponId!.Value)
            .Select(orders => (
                Id: orders.Key, Orders: orders.Count(),
                Discount: orders.Sum(order => order.ShippingDiscount + order.Items.Where(item => item.ReturnedAt is null).Sum(item => item.Discount)),
                Revenue: SalesShop.Kept(orders)))
            .OrderByDescending(coupon => coupon.Revenue).ToList();
        Assert.Equal(6, coupons.Count);
        Assert.Equal(coupons.Take(5), Coupons(top).Select(coupon => (coupon.Id, coupon.Orders, coupon.Discount, coupon.Revenue)));
    }

    [Fact]
    public async Task Only_what_she_kept_counts_and_equal_ones_have_an_order()
    {
        await using var small = await OrderSetup.StartAsync(backing);
        var (first, one) = await small.Catalog.StockedAsync(8, "First");
        var (second, two) = await small.Catalog.StockedAsync(8, "Second");
        var (third, three) = await small.Catalog.StockedAsync(8, "Third");
        var mona = await small.Api.CustomerAsync("01012345678");
        var terms = small.Api.Terms() with { StartsAt = SalesShop.Cairo("2026-12-01 00:00"), Value = 50 };
        var half = await small.Api.SaveCouponAsync(terms, "HALF");
        var part = await small.Api.SaveCouponAsync(terms with { Type = CouponType.FixedAmount, Value = 200 }, "PART");
        var door = await small.Api.SaveCouponAsync(terms with { Type = CouponType.FreeShipping, Value = null }, "DOOR");

        // 400 off, 200 of it for the line that came back.
        await SellAsync(OrderStatus.Delivered, "HALF", [two], (one, 1, 400), (two, 1, 400));
        await SellAsync(OrderStatus.Delivered, "PART", [], (two, 2, 200)); // 200 are left, in one order as well.
        await SellAsync(OrderStatus.Delivered, null, [], (three, 1, 200));
        await SellAsync(OrderStatus.Shipped, "DOOR", [three], (three, 1, 900)); // Refused as a whole.
        await SellAsync(OrderStatus.Shipped, "DOOR", [], (three, 1, 900));
        await SellAsync(OrderStatus.Cancelled, "DOOR", [], (three, 1, 900));

        var top = await TopAsync(small.Owner, "");
        Assert.Equal(
            [new Product(second, "Second", false, 2, 200), new Product(first, "First", false, 1, 200), new Product(third, "Third", false, 1, 200)],
            Products(top));
        Assert.Equal([new Used(half, "HALF", false, 1, 200, 200), new Used(part, "PART", false, 1, 200, 200)], Coupons(top));

        // One more order with the second coupon and nothing to pay for puts it first.
        await SellAsync(OrderStatus.Delivered, "PART", [], (one, 1, 200));
        Assert.Equal([part, half], Coupons(await TopAsync(small.Owner, "")).Select(coupon => coupon.Id));
        Assert.DoesNotContain(door, Coupons(await TopAsync(small.Owner, "")).Select(coupon => coupon.Id));

        Task<int> SellAsync(OrderStatus status, string? coupon, int[] returned, params (int Variant, int Quantity, decimal Price)[] lines) =>
            small.Api.SellAsync(new Sale(mona, small.Cairo, SalesShop.Cairo("2026-12-14 09:00"), status, lines)
            {
                Coupon = coupon,
                DeliveredAt = SalesShop.Cairo("2026-12-15 09:00"),
                Returned = returned,
                ReturnedAt = SalesShop.Cairo("2026-12-15 10:00"),
            });
    }

    private static async Task<JsonElement> TopAsync(Browser owner, string query) => (await owner.GetAsync($"/overview/top{query}")).Ok().Json;

    private static IEnumerable<Product> Products(JsonElement top) => top.GetProperty("products").EnumerateArray().Select(product => new Product(
        CatalogSetup.Id(product), product.GetProperty("nameEn").GetString(), product.GetProperty("isDeleted").GetBoolean(),
        product.GetProperty("pieces").GetInt32(), product.GetProperty("revenue").GetDecimal()));

    private static IEnumerable<Used> Coupons(JsonElement top) => top.GetProperty("coupons").EnumerateArray().Select(coupon => new Used(
        CatalogSetup.Id(coupon), coupon.GetProperty("code").GetString(), coupon.GetProperty("isBatch").GetBoolean(),
        coupon.GetProperty("orders").GetInt32(), coupon.GetProperty("discountTotal").GetDecimal(), coupon.GetProperty("revenue").GetDecimal()));

    private sealed record Product(int Id, string? Name, bool IsDeleted, int Pieces, decimal Revenue);

    private sealed record Used(int Id, string? Code, bool IsBatch, int Orders, decimal Discount, decimal Revenue);
}
