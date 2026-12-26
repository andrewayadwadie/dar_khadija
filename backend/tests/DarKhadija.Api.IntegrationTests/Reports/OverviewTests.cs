using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Reports;

/// <summary>T015 (015, US1, FR-001 to FR-001c, SC-002): the figures and the chart of the overview are what the orders say.</summary>
public sealed class OverviewTests(SalesShop shop, Backing backing) : IClassFixture<SalesShop>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>The days, and the moments at which they and the days before them begin and end, in Cairo. "Now" is the 15th at 10:30.</summary>
    public static TheoryData<string, string, string, string, string> Periods { get; } = new()
    {
        { "", "2026-12-15", "2026-12-15", "2026-12-14 00:00", "2026-12-14 10:30" },
        { "?period=Today", "2026-12-15", "2026-12-15", "2026-12-14 00:00", "2026-12-14 10:30" },
        { "?period=Last7", "2026-12-09", "2026-12-15", "2026-12-02 00:00", "2026-12-08 10:30" },
        { "?period=Last30", "2026-11-16", "2026-12-15", "2026-10-17 00:00", "2026-11-15 10:30" },
        { "?period=ThisMonth", "2026-12-01", "2026-12-15", "2026-11-01 00:00", "2026-11-15 10:30" },
        { "?period=Custom&from=2026-07-10&to=2026-07-10", "2026-07-10", "2026-07-10", "2026-07-09 00:00", "2026-07-10 00:00" },
        { "?period=Custom&from=2026-01-10&to=2026-01-11", "2026-01-10", "2026-01-11", "2026-01-08 00:00", "2026-01-10 00:00" },
        { "?period=Custom&from=2025-12-16&to=2026-12-15", "2025-12-16", "2026-12-15", "2024-12-16 00:00", "2025-12-15 10:30" },
        { "?period=Custom&from=2025-11-01&to=2026-08-31", "2025-11-01", "2026-08-31", "2025-01-01 00:00", "2025-11-01 00:00" },
    };

    [Theory]
    [MemberData(nameof(Periods))]
    public async Task Every_figure_is_the_sum_over_the_orders_and_lines(string query, string first, string last, string before, string beforeEnd)
    {
        var (from, to) = (SalesShop.Cairo($"{first} 00:00"), SalesShop.Cairo($"{last} 00:00").AddDays(1));
        var (earlier, end) = (SalesShop.Cairo(before), SalesShop.Cairo(beforeEnd));
        var (now, then) = (shop.Delivered(from, to), shop.Delivered(earlier, end));

        var sales = (await shop.Owner.GetAsync($"/overview/sales{query}")).Ok().Json;
        AssertRange(sales, first, last);
        Assert.Equal(last == "2026-12-15", sales.GetProperty("isComparedUntilNow").GetBoolean());
        Assert.Equal((SalesShop.Kept(now), SalesShop.Kept(then)), Amounts(sales, "delivered"));
        Assert.Equal((now.Count, then.Count), Counts(sales, "deliveredOrders"));
        Assert.Equal((Average(now), Average(then)), Averages(sales));
        Assert.Equal(SalesShop.Kept(shop.Expected(from, to)), sales.GetProperty("expected").GetDecimal());
        Assert.Equal(
            (shop.Customers.Count(customer => customer.CreatedAt >= from && customer.CreatedAt < to),
                shop.Customers.Count(customer => customer.CreatedAt >= earlier && customer.CreatedAt < end)),
            Counts(sales, "newCustomers"));

        var orders = (await shop.Owner.GetAsync($"/overview/orders{query}")).Ok().Json;
        AssertRange(orders, first, last);
        Assert.Equal(last == "2026-12-15", orders.GetProperty("isComparedUntilNow").GetBoolean());
        Assert.Equal(
            (shop.Orders.Count(order => order.PlacedAt >= from && order.PlacedAt < to),
                shop.Orders.Count(order => order.PlacedAt >= earlier && order.PlacedAt < end)),
            Counts(orders, "placed"));
    }

    [Fact]
    public async Task Today_is_compared_with_yesterday_until_the_same_time_of_day()
    {
        var sales = await SalesAsync();
        Assert.Equal((3400m, 900m), Amounts(sales, "delivered"));
        Assert.Equal((2, 1), Counts(sales, "deliveredOrders"));
        Assert.Equal((1700m, 900m), Averages(sales));
        Assert.Equal(700, sales.GetProperty("expected").GetDecimal());
        Assert.Equal((1, 1), Counts(sales, "newCustomers"));
        Assert.Equal((4, 2), Counts((await shop.Owner.GetAsync("/overview/orders")).Ok().Json, "placed"));

        // The whole of yesterday, once it is over.
        var yesterday = await SalesAsync("?period=Custom&from=2026-12-14&to=2026-12-14");
        Assert.Equal((1200m, 0m), Amounts(yesterday, "delivered"));
        Assert.Equal(2, Counts(yesterday, "newCustomers").Value);
    }

    [Theory]
    [InlineData("2026-07-10")]
    [InlineData("2026-01-10")]
    public async Task A_day_lasts_from_midnight_to_midnight_in_Cairo(string day)
    {
        var sales = await SalesAsync($"?period=Custom&from={day}&to={day}");
        var today = DateOnly.Parse(day, null);
        var last = Bars(sales).TakeLast(2).ToList();
        Assert.Equal((2110m, 2), (Amounts(sales, "delivered").Value, Counts(sales, "deliveredOrders").Value));
        Assert.Equal([new Bar(today.AddDays(-1), today.AddDays(-1), 1001, 0), new Bar(today, today, 2110, 0)], last);
    }

    [Fact]
    public async Task The_chart_has_14_days_for_a_shorter_period()
    {
        var bars = Bars(await SalesAsync());
        Assert.Equal(14, bars.Count);
        Assert.Equal((new DateOnly(2026, 12, 2), new DateOnly(2026, 12, 15)), (bars[0].From, bars[^1].To));
        AssertBars(bars);
        Assert.Equal((3400m, 700m), (bars[^1].Delivered, bars[^1].Expected));
        Assert.Equal(0, bars[0].Delivered);
    }

    [Theory]
    [InlineData("?period=Last30", "Day", 30)]
    [InlineData("?period=Custom&from=2026-10-15&to=2026-12-15", "Day", 62)]
    [InlineData("?period=Custom&from=2026-10-14&to=2026-12-15", "Month", 3)]
    [InlineData("?period=Custom&from=2025-12-16&to=2026-12-15", "Month", 13)]
    public async Task The_chart_has_days_up_to_62_and_then_months(string query, string unit, int count)
    {
        var sales = await SalesAsync(query);
        Assert.Equal(unit, sales.GetProperty("chart").GetProperty("unit").GetString());
        var bars = Bars(sales);
        Assert.Equal(count, bars.Count);
        AssertBars(bars);
        Assert.Equal(Amounts(sales, "delivered").Value, bars.Sum(bar => bar.Delivered));
        Assert.Equal(sales.GetProperty("expected").GetDecimal(), bars.Sum(bar => bar.Expected));
    }

    [Fact]
    public async Task An_order_moves_from_expected_to_delivered_and_a_later_return_lowers_that_day()
    {
        await using var small = await OrderSetup.StartAsync(backing);
        var (_, dress) = await small.Catalog.StockedAsync(8);
        var (_, scarf) = await small.Catalog.StockedAsync(8, "Silk scarf");
        var mona = await small.Api.CustomerAsync("01012345678", registeredAt: SalesShop.Cairo("2026-12-01 12:00"));
        var id = await small.Api.SellAsync(
            new Sale(mona, small.Cairo, SalesShop.Cairo("2026-12-14 09:00"), OrderStatus.Shipped, (dress, 1, 1000), (scarf, 1, 200)));

        await AssertAsync(expectedYesterday: 1200, deliveredToday: 0);
        var number = (await small.OrdersAsync()).Single().Number;
        await small.MoveAsync(number, OrderStatus.Delivered);
        await AssertAsync(expectedYesterday: 0, deliveredToday: 1200);

        await small.Api.SaveAsync(async db =>
        {
            var order = await db.Orders.Include(found => found.Items).SingleAsync(found => found.Id == id, Token);
            var actor = OrderActor.Admin(await db.AdminUsers.Select(admin => admin.Id).FirstAsync(Token));
            var line = order.Items.Single(item => item.VariantId == scarf);
            Assert.True(order.ReturnLines([new ReturnedLine(line.Id, Restock: true)], actor, small.Api.Clock.UtcNow.AddDays(7)).IsSuccess);
            return await db.SaveChangesAsync(Token);
        });
        await AssertAsync(expectedYesterday: 0, deliveredToday: 1000);

        async Task AssertAsync(decimal expectedYesterday, decimal deliveredToday)
        {
            var yesterday = (await small.Owner.GetAsync("/overview/sales?period=Custom&from=2026-12-14&to=2026-12-14")).Ok().Json;
            var today = (await small.Owner.GetAsync("/overview/sales")).Ok().Json;
            Assert.Equal((0m, expectedYesterday), (Amounts(yesterday, "delivered").Value, yesterday.GetProperty("expected").GetDecimal()));
            Assert.Equal((deliveredToday, 0m), (Amounts(today, "delivered").Value, today.GetProperty("expected").GetDecimal()));
        }
    }

    [Fact]
    public async Task A_shop_without_orders_has_zeros_and_no_average()
    {
        await using var api = await AdminApi.StartAsync(backing);
        var owner = await api.SignInAsOwnerAsync();

        var sales = (await owner.GetAsync("/overview/sales?period=Last30")).Ok().Json;
        Assert.Equal((0m, 0m), Amounts(sales, "delivered"));
        Assert.Equal((null, null), Averages(sales));
        Assert.Equal((0, 0), Counts(sales, "newCustomers"));
        Assert.Equal(30, Bars(sales).Count);
        Assert.All(Bars(sales), bar => Assert.Equal((0m, 0m), (bar.Delivered, bar.Expected)));
        Assert.Equal((0, 0), Counts((await owner.GetAsync("/overview/orders")).Ok().Json, "placed"));
        var top = (await owner.GetAsync("/overview/top")).Ok().Json;
        Assert.Equal((0, 0), (top.GetProperty("products").GetArrayLength(), top.GetProperty("coupons").GetArrayLength()));
    }

    [Theory]
    [InlineData("?period=Custom", "from", "to")]
    [InlineData("?period=Custom&from=2026-12-10&to=2026-12-09", "to")]
    [InlineData("?period=Custom&from=2026-12-10&to=2026-12-16", "to")]
    [InlineData("?period=Custom&from=2025-12-14&to=2026-12-15", "to")]
    [InlineData("?period=Last7&from=2026-12-10", "from")]
    public async Task Days_that_make_no_period_are_refused(string query, params string[] fields)
    {
        foreach (var path in new[] { "orders", "sales", "top" })
        {
            var refused = await shop.Owner.GetAsync($"/overview/{path}{query}");
            refused.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
            Assert.Equal(fields, refused.Json.GetProperty("errors").EnumerateObject().Select(field => field.Name));
        }
    }

    [Fact]
    public async Task The_answer_says_when_the_figures_were_taken()
    {
        foreach (var path in new[] { "orders", "sales" })
        {
            var answer = (await shop.Owner.GetAsync($"/overview/{path}")).Ok().Json;
            Assert.Equal(shop.Api.Clock.UtcNow, answer.GetProperty("takenAt").GetDateTime());
        }
    }

    [Fact]
    public async Task Order_staff_get_only_the_orders_that_were_placed()
    {
        await using var api = await AdminApi.StartAsync(backing);
        await api.AddAdminAsync("orders@example.com", AdminRole.OrdersStaff);
        var staff = await api.SignInAsync("orders@example.com");

        var orders = (await staff.GetAsync("/overview/orders")).Ok().Json;
        Assert.Equal(["range", "takenAt", "isComparedUntilNow", "placed"], orders.EnumerateObject().Select(field => field.Name));
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/overview/sales")).Status);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/overview/top")).Status);
    }

    private async Task<JsonElement> SalesAsync(string query = "") => (await shop.Owner.GetAsync($"/overview/sales{query}")).Ok().Json;

    private void AssertBars(IReadOnlyList<Bar> bars) => Assert.All(bars, bar =>
    {
        var (from, to) = (CairoTime.StartOf(bar.From), CairoTime.StartOf(bar.To.AddDays(1)));
        Assert.Equal(
            (SalesShop.Kept(shop.Delivered(from, to)), SalesShop.Kept(shop.Expected(from, to))), (bar.Delivered, bar.Expected));
    });

    private static void AssertRange(JsonElement answer, string first, string last)
    {
        var range = answer.GetProperty("range");
        Assert.Equal((first, last), (range.GetProperty("from").GetString(), range.GetProperty("to").GetString()));
    }

    private static decimal? Average(IReadOnlyList<Order> orders) =>
        orders.Count == 0 ? null : decimal.Round(SalesShop.Kept(orders) / orders.Count, 2, MidpointRounding.AwayFromZero);

    private static (decimal Value, decimal Previous) Amounts(JsonElement answer, string name) =>
        (answer.GetProperty(name).GetProperty("value").GetDecimal(), answer.GetProperty(name).GetProperty("previous").GetDecimal());

    private static (int Value, int Previous) Counts(JsonElement answer, string name) =>
        (answer.GetProperty(name).GetProperty("value").GetInt32(), answer.GetProperty(name).GetProperty("previous").GetInt32());

    private static (decimal? Value, decimal? Previous) Averages(JsonElement sales)
    {
        var average = sales.GetProperty("averageOrder");
        return (Optional(average.GetProperty("value")), Optional(average.GetProperty("previous")));

        static decimal? Optional(JsonElement value) => value.ValueKind is JsonValueKind.Null ? null : value.GetDecimal();
    }

    private static List<Bar> Bars(JsonElement sales) => [.. sales.GetProperty("chart").GetProperty("points").EnumerateArray().Select(point => new Bar(
        DateOnly.Parse(point.GetProperty("from").GetString()!, null), DateOnly.Parse(point.GetProperty("to").GetString()!, null),
        point.GetProperty("delivered").GetDecimal(), point.GetProperty("expected").GetDecimal()))];

    private sealed record Bar(DateOnly From, DateOnly To, decimal Delivered, decimal Expected);
}
