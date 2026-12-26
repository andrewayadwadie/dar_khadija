using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Api.IntegrationTests.Reports;

/// <summary>T047 (015, US3, FR-004a): what became of the orders that were placed in a period.</summary>
public sealed class CancellationReportTests(SalesShop shop, Backing backing) : IClassFixture<SalesShop>
{
    [Fact]
    public async Task This_month_counts_the_orders_by_the_day_they_were_placed()
    {
        var report = await shop.Owner.ReportAsync("cancellations", "?period=ThisMonth");

        Assert.Equal(("2026-12-01", "2026-12-15"), (report.GetProperty("range").Text("from"), report.GetProperty("range").Text("to")));
        Assert.Equal(new Figures(20, 6, 12, 1, 1, 3200), Read(report)); // A scarf for 200, and two abayas that were never paid for.
        Assert.Equal((0.05m, 0.0769m), (report.Money("cancelledRate"), report.Money("returnedRate")));
        Assert.Equal([("NoAnswer", "Staff", 1)], Reasons(report));
    }

    [Theory]
    [InlineData("2025-10-01", "2026-09-30")]
    [InlineData("2025-12-16", "2026-12-15")]
    [InlineData("2026-11-15", "2026-11-15")]
    public async Task Every_figure_is_the_count_over_the_orders(string first, string last)
    {
        var report = await shop.Owner.ReportAsync("cancellations", $"?period=Custom&from={first}&to={last}");

        var (from, to) = ReportAnswers.Moments(ReportAnswers.Day(first), ReportAnswers.Day(last));
        var placed = shop.Orders.Where(order => order.PlacedAt >= from && order.PlacedAt < to).ToList();
        int Count(params OrderStatus[] statuses) => placed.Count(order => statuses.Contains(order.Status));
        Assert.Equal(
            new Figures(
                placed.Count, Count(OrderStatus.Pending, OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped),
                Count(OrderStatus.Delivered), Count(OrderStatus.Cancelled), Count(OrderStatus.Returned),
                placed.SelectMany(order => order.Items).Where(item => item.ReturnedAt is not null).Sum(item => item.LineTotal - item.Discount)),
            Read(report));
        Assert.Equal(
            placed.Where(order => order.Status is OrderStatus.Cancelled).GroupBy(order => order.CancelReason!.Value)
                .OrderByDescending(orders => orders.Count()).ThenBy(orders => orders.Key).Select(orders => (orders.Key.ToString(), orders.Count())),
            Reasons(report).Select(row => (row.Reason, row.Count)));
        Assert.Equal(report.Int("cancelled"), Reasons(report).Sum(row => row.Count));
    }

    [Fact]
    public async Task Every_reason_says_who_cancelled()
    {
        await using var small = await OrderSetup.StartAsync(backing);
        var (_, dress) = await small.Catalog.StockedAsync(8);
        var mona = await small.Api.CustomerAsync("01012345678");
        foreach (var reason in Enum.GetValues<CancelReason>().Append(CancelReason.OutOfStock))
        {
            await SellAsync(OrderStatus.Cancelled, sale => sale with { CancelReason = reason });
        }

        var report = await small.Owner.ReportAsync("cancellations");

        Assert.Equal(
            [
                ("OutOfStock", "Staff", 2), ("ChangedMind", "Customer", 1), ("WrongItems", "Customer", 1), ("WrongAddress", "Customer", 1),
                ("TakesTooLong", "Customer", 1), ("CustomerOther", "Customer", 1), ("NoAnswer", "Staff", 1), ("CustomerAsked", "Staff", 1),
                ("Suspicious", "Staff", 1), ("StaffOther", "Staff", 1),
            ],
            Reasons(report));

        // Everything was cancelled, so nothing was delivered that could come back.
        Assert.Equal(1, report.Money("cancelledRate"));
        Assert.Equal(JsonValueKind.Null, report.GetProperty("returnedRate").ValueKind);

        Task<int> SellAsync(OrderStatus status, Func<Sale, Sale> change) => small.Api.SellAsync(
            change(new Sale(mona, small.Cairo, SalesShop.Cairo("2026-12-15 08:00"), status, (dress, 1, 500))));
    }

    [Fact]
    public async Task What_came_back_counts_for_what_she_would_have_paid()
    {
        await using var small = await OrderSetup.StartAsync(backing);
        var (_, dress) = await small.Catalog.StockedAsync(8);
        var (_, scarf) = await small.Catalog.StockedAsync(8, "Scarf");
        var mona = await small.Api.CustomerAsync("01012345678");
        await small.Api.SaveCouponAsync(small.Api.Terms() with { StartsAt = SalesShop.Cairo("2026-12-01 00:00"), Value = 50 }, "HALF");

        await SellAsync(OrderStatus.Shipped, dress, scarf); // Refused at the door as a whole: 600.
        await SellAsync(OrderStatus.Shipped, scarf); // And in part: 100.
        await SellAsync(OrderStatus.Delivered, dress, scarf); // Sent back later as a whole: 600.
        await SellAsync(OrderStatus.Delivered, dress); // And in part: 500.
        await SellAsync(OrderStatus.Delivered);
        await SellAsync(OrderStatus.Shipped);

        var report = await small.Owner.ReportAsync("cancellations");

        Assert.Equal(new Figures(6, 1, 3, 0, 2, 1800), Read(report));
        Assert.Equal((0m, 0.4m), (report.Money("cancelledRate"), report.Money("returnedRate")));
        Assert.Empty(Reasons(report));

        Task<int> SellAsync(OrderStatus status, params int[] returned) => small.Api.SellAsync(
            new Sale(mona, small.Cairo, SalesShop.Cairo("2026-12-15 01:00"), status, (dress, 1, 1000), (scarf, 1, 200))
            {
                Coupon = "HALF",
                Returned = returned,
                ReturnedAt = SalesShop.Cairo("2026-12-15 09:00"),
            });
    }

    [Fact]
    public async Task Without_orders_there_are_no_rates()
    {
        var report = await shop.Owner.ReportAsync("cancellations", "?period=Custom&from=2024-01-01&to=2024-12-31");

        Assert.Equal(new Figures(0, 0, 0, 0, 0, 0), Read(report));
        Assert.Equal(JsonValueKind.Null, report.GetProperty("cancelledRate").ValueKind);
        Assert.Equal(JsonValueKind.Null, report.GetProperty("returnedRate").ValueKind);
        Assert.Empty(Reasons(report));
    }

    private static Figures Read(JsonElement report) => new(
        report.Int("placed"), report.Int("open"), report.Int("delivered"), report.Int("cancelled"), report.Int("returned"),
        report.Money("returnedLinesValue"));

    private static IEnumerable<(string Reason, string By, int Count)> Reasons(JsonElement report) =>
        report.Rows("byReason").Select(row => (row.Text("reason")!, row.Text("by")!, row.Int("count")));

    private sealed record Figures(int Placed, int Open, int Delivered, int Cancelled, int Returned, decimal ReturnedLinesValue);
}
