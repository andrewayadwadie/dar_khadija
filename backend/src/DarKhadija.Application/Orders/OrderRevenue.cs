using DarKhadija.Application.Reports;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Application.Orders;

/// <summary>An order whose money counts, on the day it counts.</summary>
internal sealed class CountedOrder
{
    public required int Id { get; init; }

    public required int CustomerId { get; init; }

    /// <summary>The delivery, or the order itself while the delivery is still expected.</summary>
    public required DateTime At { get; init; }

    /// <summary>What she pays for the lines she keeps, after the discount and without the delivery.</summary>
    public required decimal Revenue { get; init; }

    /// <summary>What she pays for the delivery. With the revenue it is the cash the courier takes.</summary>
    public required decimal ShippingFee { get; init; }
}

/// <summary>
/// The only place where a query says what revenue is: which orders count, on which day and for how much (015, FR-001a).
/// The same as <see cref="Order.Revenue"/>; a test compares the two.
/// </summary>
internal static class OrderRevenue
{
    public static IQueryable<CountedOrder> Delivered(this IQueryable<Order> orders) => orders
        .Where(order => order.Status == OrderStatus.Delivered)
        .Select(order => new CountedOrder
        {
            Id = order.Id,
            CustomerId = order.CustomerId,
            At = order.DeliveredAt!.Value,
            Revenue = order.AmountToCollect - order.ShippingFee,
            ShippingFee = order.ShippingFee,
        });

    public static IQueryable<CountedOrder> Expected(this IQueryable<Order> orders) => orders
        .Where(order => OrderPolicy.ExpectedStatuses.Contains(order.Status))
        .Select(order => new CountedOrder
        {
            Id = order.Id,
            CustomerId = order.CustomerId,
            At = order.PlacedAt,
            Revenue = order.AmountToCollect - order.ShippingFee,
            ShippingFee = order.ShippingFee,
        });

    public static IQueryable<CountedOrder> Within(this IQueryable<CountedOrder> orders, Moments during) =>
        orders.Where(order => order.At >= during.Start && order.At < during.End);
}
