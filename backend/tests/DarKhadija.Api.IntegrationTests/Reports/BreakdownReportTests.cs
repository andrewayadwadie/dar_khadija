using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Api.IntegrationTests.Reports;

/// <summary>T046 (015, US3, FR-004, SC-002): the same sales by category, product, governorate and coupon.</summary>
public sealed class BreakdownReportTests(SalesShop shop, Backing backing) : IClassFixture<SalesShop>
{
    private const string ThisMonth = "?period=ThisMonth";

    [Fact]
    public async Task Categories_are_those_of_today_under_their_main_one()
    {
        var report = await shop.Owner.ReportAsync("categories", ThisMonth);

        // The scarf was one of the dresses when it was sold. The deleted coat still is.
        var rows = report.Rows();
        Assert.Equal(
            [new Sold(shop.DressesId, "Dresses", false, 14, 9600), new Sold(shop.ScarvesId, "Scarves", false, 1, 200)], rows.Select(Read));
        Assert.Equal([new Sold(shop.EveningId, "Evening", false, 6, 4700)], rows[0].Rows("children").Select(Read));
        Assert.Empty(rows[1].Rows("children"));
        Assert.Equal((15, 9800m), Totals(report.GetProperty("total")));
    }

    [Fact]
    public async Task Products_are_those_that_brought_most_first()
    {
        var report = await shop.Owner.ReportAsync("products", ThisMonth);

        Assert.Equal(
            [
                new Sold(shop.Dress.Product, "Evening dress", false, 6, 4700), new Sold(shop.Coat.Product, "Coat", true, 1, 2000),
                new Sold(shop.Abaya.Product, "Abaya", false, 1, 1200), new Sold(shop.Skirt.Product, "Skirt", false, 2, 950),
                new Sold(shop.Shawl.Product, "Shawl", false, 3, 450), new Sold(shop.Blouse.Product, "Blouse", false, 1, 300),
                new Sold(shop.Scarf.Product, "Silk scarf", false, 1, 200),
            ],
            report.Rows("items").Select(Read));
        Assert.Equal((1, 50, 7), (report.Int("page"), report.Int("pageSize"), report.Int("total")));
        Assert.Equal((15, 9800m), Totals(report.GetProperty("totals")));

        // A page after the last one is empty, and the totals are still those of all.
        var after = await shop.Owner.ReportAsync("products", $"{ThisMonth}&page=2");
        Assert.Empty(after.Rows("items"));
        Assert.Equal((7, (15, 9800m)), (after.Int("total"), Totals(after.GetProperty("totals"))));
    }

    [Fact]
    public async Task Governorates_are_those_the_parcels_went_to()
    {
        var report = await shop.Owner.ReportAsync("governorates", ThisMonth);

        // She paid nothing for the parcel to Giza.
        var (from, to) = (SalesShop.Cairo("2026-12-01 00:00"), SalesShop.Cairo("2026-12-16 00:00"));
        var fees = shop.Delivered(from, to).Sum(order => order.ShippingFee);
        Assert.True(fees > 0);
        Assert.Equal(
            [(shop.Shop.Cairo, 11, 9000m, fees), (shop.Shop.Giza, 1, 800m, 0m)],
            report.Rows().Select(row => (CatalogSetup.Id(row), row.Int("orders"), row.Money("revenue"), row.Money("deliveryFees"))));
        Assert.All(report.Rows(), row => Assert.False(string.IsNullOrEmpty(row.Text("nameAr")) || string.IsNullOrEmpty(row.Text("nameEn"))));
        var total = report.GetProperty("total");
        Assert.Equal((12, 9800m, fees), (total.Int("orders"), total.Money("revenue"), total.Money("deliveryFees")));
    }

    [Fact]
    public async Task Coupons_have_what_they_took_off_and_the_last_row_is_without_one()
    {
        var report = await shop.Owner.ReportAsync("coupons", ThisMonth);

        // The one of an order on its way is not here yet.
        Assert.Equal(
            [
                new Used(shop.Coupons["SALE20"], "SALE20", 1, 300, 0, 1200), new Used(shop.Coupons["VIP"], "VIP", 2, 1000, 0, 1000),
                new Used(shop.Coupons["SHIPFREE"], "SHIPFREE", 1, 0, 70, 800), new Used(shop.Coupons["MINUS100"], "MINUS100", 1, 100, 0, 300),
                new Used(null, null, 7, 0, 0, 6500),
            ],
            report.Rows().Select(row => new Used(
                row.GetProperty("id").ValueKind is JsonValueKind.Null ? null : row.Int("id"), row.Text("code"), row.Int("orders"),
                row.Money("discount"), row.Money("waivedDelivery"), row.Money("revenue"))));
        var total = report.GetProperty("total");
        Assert.Equal(
            (12, 1400m, 70m, 9800m), (total.Int("orders"), total.Money("discount"), total.Money("waivedDelivery"), total.Money("revenue")));
    }

    [Theory]
    [InlineData("")]
    [InlineData("?period=Last7")]
    [InlineData("?period=Last30")]
    [InlineData(ThisMonth)]
    [InlineData("?period=Custom&from=2026-07-10&to=2026-07-10")]
    [InlineData("?period=Custom&from=2025-11-01&to=2026-08-31")]
    [InlineData("?period=Custom&from=2025-12-16&to=2026-12-15")]
    public async Task All_of_them_have_the_total_of_the_sales_and_of_the_overview(string query)
    {
        var sales = (await shop.Owner.ReportAsync("sales", query)).GetProperty("total");
        var overview = (await shop.Owner.GetAsync($"/overview/sales{query}")).Ok().Json;
        var categories = await shop.Owner.ReportAsync("categories", query);
        var products = await shop.Owner.ReportAsync("products", query);
        var governorates = await shop.Owner.ReportAsync("governorates", query);
        var coupons = await shop.Owner.ReportAsync("coupons", query);

        var revenue = sales.Money("revenue");
        Assert.True(revenue > 0);
        Assert.Equal(revenue, overview.GetProperty("delivered").Money("value"));
        Assert.Equal(sales.Int("delivered"), overview.GetProperty("deliveredOrders").Int("value"));
        foreach (var (report, rows, total) in new[]
        {
            (categories, "rows", "total"), (products, "items", "totals"), (governorates, "rows", "total"), (coupons, "rows", "total"),
        })
        {
            Assert.Equal(revenue, report.GetProperty(total).Money("revenue"));
            Assert.Equal(revenue, report.Rows(rows).Sum(row => row.Money("revenue")));
        }

        Assert.Equal(categories.GetProperty("total").Int("pieces"), products.GetProperty("totals").Int("pieces"));
        Assert.Equal(sales.Money("deliveryFees"), governorates.GetProperty("total").Money("deliveryFees"));
        Assert.Equal(sales.Money("discount"), coupons.GetProperty("total").Money("discount"));
        Assert.All(new[] { governorates, coupons }, report =>
        {
            Assert.Equal(sales.Int("delivered"), report.GetProperty("total").Int("orders"));
            Assert.Equal(sales.Int("delivered"), report.Rows().Sum(row => row.Int("orders")));
        });
    }

    [Theory]
    [InlineData("categories", "rows", "total")]
    [InlineData("products", "items", "totals")]
    [InlineData("governorates", "rows", "total")]
    [InlineData("coupons", "rows", "total")]
    public async Task Days_without_a_delivery_have_no_rows(string report, string rows, string total)
    {
        var empty = await shop.Owner.ReportAsync(report, "?period=Custom&from=2024-01-01&to=2024-12-31");
        Assert.Empty(empty.Rows(rows));
        Assert.Equal(0, empty.GetProperty(total).Money("revenue"));
    }

    [Fact]
    public async Task Deleted_categories_keep_their_sales()
    {
        await using var small = await OrderSetup.StartAsync(backing);
        var owner = small.Owner;
        var old = CatalogSetup.Id((await owner.PostAsync("/categories", new CategoryBody("قديم", "Old"))).Ok().Json);
        var under = CatalogSetup.Id((await owner.PostAsync("/categories", new CategoryBody("قديم جداً", "Very old", ParentId: old))).Ok().Json);
        var (first, one) = await small.Catalog.StockedAsync(8, "First");
        var (second, two) = await small.Catalog.StockedAsync(8, "Second");
        (await owner.PostAsync("/products/bulk", new { ids = new[] { first }, action = "Move", categoryId = under })).Ok();
        (await owner.PostAsync("/products/bulk", new { ids = new[] { second }, action = "Move", categoryId = old })).Ok();
        var mona = await small.Api.CustomerAsync("01012345678");
        await small.Api.SellAsync(new Sale(
            mona, small.Cairo, SalesShop.Cairo("2026-12-14 09:00"), OrderStatus.Delivered, (one, 2, 300), (two, 1, 150))
        {
            DeliveredAt = SalesShop.Cairo("2026-12-15 09:00"),
        });
        foreach (var path in new[] { $"/products/{first}", $"/products/{second}", $"/categories/{under}", $"/categories/{old}" })
        {
            (await owner.DeleteAsync(path)).Ok();
        }

        var report = await owner.ReportAsync("categories");

        var row = Assert.Single(report.Rows());
        Assert.Equal(new Sold(old, "Old", true, 3, 750), Read(row));
        Assert.Equal(new Sold(under, "Very old", true, 2, 600), Read(Assert.Single(row.Rows("children"))));
    }

    private static Sold Read(JsonElement row) => new(
        CatalogSetup.Id(row), row.Text("nameEn"), row.GetProperty("isDeleted").GetBoolean(), row.Int("pieces"), row.Money("revenue"));

    private static (int Pieces, decimal Revenue) Totals(JsonElement total) => (total.Int("pieces"), total.Money("revenue"));

    private sealed record Sold(int Id, string? Name, bool IsDeleted, int Pieces, decimal Revenue);

    private sealed record Used(int? Id, string? Code, int Orders, decimal Discount, decimal Waived, decimal Revenue);
}
