using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders;
using DarKhadija.Application.Reports;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Reports;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Reports;

/// <summary>T006 (015): what an order counts for is one rule, for <see cref="Order.Revenue"/> and for a query.</summary>
public sealed class OrderRevenueTests(Backing backing) : IAsyncLifetime
{
    private static readonly DateTime Noon = new(2026, 12, 1, 10, 0, 0, DateTimeKind.Utc);

    private OrderSetup _shop = null!;
    private int _dress;
    private int _scarf;
    private int _mona;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        (_, _dress) = await _shop.Catalog.StockedAsync(40);
        (_, _scarf) = await _shop.Catalog.StockedAsync(40, "Silk scarf");
        _mona = await _shop.Api.CustomerAsync("01012345678");
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Every_kind_of_order_counts_the_same_in_a_query_and_over_its_lines()
    {
        var terms = _shop.Api.Terms() with { StartsAt = Noon.AddDays(-1) };
        await _shop.Api.SaveCouponAsync(terms, "PART20");
        await _shop.Api.SaveCouponAsync(terms with { Type = CouponType.FixedAmount, Value = 100 }, "FIXED100");
        await _shop.Api.SaveCouponAsync(terms with { Type = CouponType.FreeShipping, Value = null }, "SHIPFREE");
        foreach (var status in Enum.GetValues<OrderStatus>().Where(status => status is not OrderStatus.Returned))
        {
            await SellAsync(status);
        }

        foreach (var coupon in new[] { "PART20", "FIXED100", "SHIPFREE" })
        {
            await SellAsync(OrderStatus.Shipped, coupon);
            await SellAsync(OrderStatus.Delivered, coupon);
            await SellAsync(OrderStatus.Delivered, coupon, _scarf);
        }

        await SellAsync(OrderStatus.Shipped, returned: _scarf); // At the door, so it is delivered.
        await SellAsync(OrderStatus.Delivered, returned: _scarf);
        await SellAsync(OrderStatus.Shipped, null, _dress, _scarf);
        await SellAsync(OrderStatus.Delivered, null, _dress, _scarf);

        var orders = await _shop.OrdersAsync();
        var (delivered, expected) = await _shop.Api.WithDbAsync(async db => (
            await db.Orders.Delivered().OrderBy(order => order.Id).ToListAsync(Token),
            await db.Orders.Expected().OrderBy(order => order.Id).ToListAsync(Token)));

        // 1 of every status, 9 with a coupon, 4 with something returned, of which 2 as a whole.
        Assert.Equal((19, 9, 6), (orders.Count, delivered.Count, expected.Count));
        Assert.Equal(
            orders.Where(order => order.Status is OrderStatus.Delivered)
                .Select(order => (order.Id, _mona, order.DeliveredAt!.Value, order.Revenue, order.ShippingFee)),
            delivered.Select(order => (order.Id, order.CustomerId, order.At, order.Revenue, order.ShippingFee)));
        Assert.Equal(
            orders.Where(order => OrderPolicy.ExpectedStatuses.Contains(order.Status))
                .Select(order => (order.Id, _mona, order.PlacedAt, order.Revenue, order.ShippingFee)),
            expected.Select(order => (order.Id, order.CustomerId, order.At, order.Revenue, order.ShippingFee)));
        Assert.All(delivered.Concat(expected), counted =>
        {
            var order = orders.Single(order => order.Id == counted.Id);
            Assert.Equal(order.Items.Where(item => item.ReturnedAt is null).Sum(item => item.LineTotal - item.Discount), counted.Revenue);
            Assert.Equal(order.AmountToCollect, counted.Revenue + counted.ShippingFee);
        });

        // By hand: two dresses for 1,200 and a scarf for 199.50.
        Assert.Equal(2599.50m, delivered.First().Revenue);
        Assert.All(orders.Where(order => order.Status is OrderStatus.Pending or OrderStatus.Cancelled or OrderStatus.Returned),
            order => Assert.Equal(0, order.Revenue));
    }

    [Fact]
    public async Task SQL_adds_up_the_hours_of_days_in_Cairo_from_midnight_to_midnight()
    {
        // 10 July 2026 lasts from 21:00 to 21:00 UTC, 10 December from 22:00 to 22:00.
        foreach (var day in new[] { new DateOnly(2026, 7, 10), new DateOnly(2026, 12, 10) })
        {
            var (start, end) = (CairoTime.StartOf(day), CairoTime.StartOf(day.AddDays(1)));
            foreach (var at in new[] { start.AddMinutes(-1), start, start.AddHours(12), start.AddHours(12).AddMinutes(30), end.AddMinutes(-1), end })
            {
                await _shop.Api.SellAsync(Sale(OrderStatus.Delivered) with { PlacedAt = start.AddDays(-3), DeliveredAt = at });
            }

            var days = new DaySpan(day, day);
            var hours = await _shop.Api.WithDbAsync(db => db.Orders.Delivered().Within(Moments.Of(days))
                .GroupBy(order => new { order.At.Date, order.At.Hour })
                .Select(hour => new Counted(hour.Key.Date, hour.Key.Hour, hour.Count(), hour.Sum(order => order.Revenue)))
                .ToListAsync(Token));

            Assert.Equal(3, hours.Count);
            var part = Assert.Single(CairoHours.Split(days, DayGroup.Day, hours));
            Assert.Equal((4, 4 * 2599.50m), (part.Hours.Sum(hour => hour.Orders), part.Hours.Sum(hour => hour.Revenue)));
        }
    }

    private sealed record Counted(DateTime Date, int Hour, int Orders, decimal Revenue) : IUtcHour;

    private Sale Sale(OrderStatus status) => new(_mona, _shop.Cairo, Noon, status, (_dress, 2, 1200), (_scarf, 1, 199.50m));

    private Task<int> SellAsync(OrderStatus status, string? coupon = null, params int[] returned) =>
        _shop.Api.SellAsync(Sale(status) with { Coupon = coupon, Returned = returned });
}
