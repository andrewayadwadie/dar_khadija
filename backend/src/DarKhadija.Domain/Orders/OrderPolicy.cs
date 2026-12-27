using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Orders;

/// <summary>The rules about orders that need more than one order, or only the clock.</summary>
public static class OrderPolicy
{
    /// <summary>How long an order may wait to be confirmed (FR-009b). The system only marks it and never cancels.</summary>
    public static readonly TimeSpan LateAfter = TimeSpan.FromHours(24);

    /// <summary>Not at an end yet. These count against her limit and keep her account from being deleted.</summary>
    public static IReadOnlyList<OrderStatus> OpenStatuses { get; } =
        [OrderStatus.Pending, OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped];

    /// <summary>Confirmed by the shop and not delivered yet, so their money is expected (015).</summary>
    public static IReadOnlyList<OrderStatus> ExpectedStatuses { get; } =
        [OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped];

    /// <summary>A pending order placed before this is late.</summary>
    public static DateTime LateBefore(DateTime now) => now - LateAfter;

    public static bool IsLate(OrderStatus status, DateTime placedAt, DateTime now) =>
        status is OrderStatus.Pending && placedAt < LateBefore(now);

    /// <summary>Whether she may place another order (FR-011a).</summary>
    /// <param name="open">Her orders in one of the <see cref="OpenStatuses"/>.</param>
    /// <param name="most">The Owner's setting.</param>
    public static Result CheckOpenOrders(int open, int most) =>
        open < most ? Result.Success() : OrderErrors.TooManyOpen;
}
