using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Api.IntegrationTests.Reports;

/// <summary>T045 (015, US3, FR-004): what was sold by day, week and month.</summary>
public sealed class SalesReportTests(SalesShop shop) : IClassFixture<SalesShop>
{
    [Fact]
    public async Task This_month_has_a_row_for_every_day_also_without_sales()
    {
        var report = await shop.Owner.ReportAsync("sales", "?period=ThisMonth");

        Assert.Equal(("2026-12-01", "2026-12-15"), (report.GetProperty("range").Text("from"), report.GetProperty("range").Text("to")));
        // Placed on their day, delivered on theirs.
        Assert.Equal(
            [
                new Row(1, 1, 1, 150, 0), new Row(2, 2, 0, 0, 0), new Row(3, 2, 0, 0, 0), new Row(4, 0, 2, 1000, 1000), new Row(5, 1, 0, 0, 0),
                new Row(6, 2, 0, 0, 0), new Row(7, 1, 1, 800, 0), new Row(8, 1, 2, 950, 0), new Row(9, 0, 1, 2000, 0), new Row(10, 0, 1, 300, 0),
                new Row(11, 0, 0, 0, 0), new Row(12, 1, 0, 0, 0), new Row(13, 1, 0, 0, 0), new Row(14, 4, 2, 1200, 100), new Row(15, 4, 2, 3400, 300),
            ],
            report.Rows().Select(row => new Row(row.Day("from").Day, row.Int("placed"), row.Int("delivered"), row.Money("revenue"), row.Money("discount"))));
        Assert.All(report.Rows(), row => Assert.Equal(row.Text("from"), row.Text("to")));
        var total = report.GetProperty("total");
        Assert.Equal((20, 12, 9800m, 1400m), (total.Int("placed"), total.Int("delivered"), total.Money("revenue"), total.Money("discount")));
    }

    [Fact]
    public async Task Weeks_begin_on_saturday_and_both_ends_may_be_parts_of_one()
    {
        var weeks = await shop.Owner.ReportAsync("sales", "?period=ThisMonth&groupBy=Week");
        Assert.Equal(
            [("2026-12-01", "2026-12-04", 3, 1150m), ("2026-12-05", "2026-12-11", 5, 4050m), ("2026-12-12", "2026-12-15", 4, 4600m)],
            weeks.Rows().Select(row => (row.Text("from"), row.Text("to"), row.Int("delivered"), row.Money("revenue"))));

        var months = await shop.Owner.ReportAsync("sales", "?period=Custom&from=2026-10-20&to=2026-12-03&groupBy=Month");
        Assert.Equal(
            [("2026-10-20", "2026-10-31"), ("2026-11-01", "2026-11-30"), ("2026-12-01", "2026-12-03")],
            months.Rows().Select(row => (row.Text("from"), row.Text("to"))));
    }

    [Theory]
    [InlineData("2025-11-01", "2026-03-31", "Day")]
    [InlineData("2025-11-01", "2026-03-31", "Week")]
    [InlineData("2026-05-01", "2026-10-28", "Week")] // In summer time.
    [InlineData("2025-12-16", "2026-12-15", "Month")]
    public async Task Every_row_is_the_sum_over_the_orders_and_lines_of_its_days(string from, string to, string groupBy)
    {
        var report = await shop.Owner.ReportAsync("sales", $"?period=Custom&from={from}&to={to}&groupBy={groupBy}");

        var rows = report.Rows();
        Assert.Equal((from, to), (rows[0].Text("from"), rows[^1].Text("to")));
        for (var index = 1; index < rows.Count; index++)
        {
            Assert.Equal(rows[index - 1].Day("to").AddDays(1), rows[index].Day("from"));
            Assert.True(groupBy is not "Week" || rows[index].Day("from").DayOfWeek is DayOfWeek.Saturday);
        }

        Assert.All(rows, row => AssertFigures(row, row.Day("from"), row.Day("to")));
        AssertFigures(report.GetProperty("total"), rows[0].Day("from"), rows[^1].Day("to"));
        Assert.True(report.GetProperty("total").Int("delivered") > 0);
    }

    [Fact]
    public async Task Days_before_the_shop_have_rows_of_nothing()
    {
        var report = await shop.Owner.ReportAsync("sales", "?period=Custom&from=2024-02-28&to=2024-03-01");

        Assert.Equal(["2024-02-28", "2024-02-29", "2024-03-01"], report.Rows().Select(row => row.Text("from")));
        Assert.All(report.Rows().Append(report.GetProperty("total")), row => Assert.Equal(
            (0, 0, 0m, 0m, 0m, 0m),
            (row.Int("placed"), row.Int("delivered"), row.Money("revenue"), row.Money("discount"), row.Money("deliveryFees"), row.Money("collected"))));
    }

    [Theory]
    [InlineData("?groupBy=Year")]
    [InlineData("?groupBy=9")]
    [InlineData("?period=Custom&from=2026-12-01")]
    [InlineData("?period=Custom&from=2025-01-01&to=2026-12-15")]
    [InlineData("?period=Custom&from=2026-12-01&to=2026-12-16")]
    [InlineData("?period=Today&from=2026-12-01")]
    public async Task Days_and_groups_that_do_not_exist_are_refused(string query) =>
        Assert.Equal(HttpStatusCode.BadRequest, (await shop.Owner.GetAsync($"/reports/sales{query}")).Status);

    private void AssertFigures(JsonElement row, DateOnly first, DateOnly last)
    {
        var (from, to) = ReportAnswers.Moments(first, last);
        var delivered = shop.Delivered(from, to);
        Assert.Equal(shop.Orders.Count(order => order.PlacedAt >= from && order.PlacedAt < to), row.Int("placed"));
        Assert.Equal(delivered.Count, row.Int("delivered"));
        Assert.Equal(SalesShop.Kept(delivered), row.Money("revenue"));
        Assert.Equal(
            delivered.SelectMany(order => order.Items).Where(item => item.ReturnedAt is null).Sum(item => item.Discount), row.Money("discount"));
        Assert.Equal(delivered.Sum(order => order.ShippingFee), row.Money("deliveryFees"));

        // The cash that the couriers brought.
        Assert.Equal(delivered.Sum(order => order.AmountToCollect), row.Money("collected"));
        Assert.Equal(row.Money("collected"), row.Money("revenue") + row.Money("deliveryFees"));
    }

    private sealed record Row(int Day, int Placed, int Delivered, decimal Revenue, decimal Discount);
}
