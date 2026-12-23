namespace DarKhadija.Domain.Orders;

/// <summary>
/// Which status may follow which (011, FR-006). Nothing leads back. An order becomes
/// <see cref="OrderStatus.Returned"/> only by returning its lines, so that status is never chosen here.
/// </summary>
public static class OrderTransitions
{
    /// <summary>What this actor can choose next, the usual step first.</summary>
    public static IReadOnlyList<OrderStatus> Next(OrderStatus from, OrderActorType actor) => (actor, from) switch
    {
        (OrderActorType.Customer, OrderStatus.Pending) => [OrderStatus.Cancelled],
        (OrderActorType.Admin, OrderStatus.Pending) => [OrderStatus.Confirmed, OrderStatus.Cancelled],
        (OrderActorType.Admin, OrderStatus.Confirmed) => [OrderStatus.Preparing, OrderStatus.Cancelled],
        (OrderActorType.Admin, OrderStatus.Preparing) => [OrderStatus.Shipped, OrderStatus.Cancelled],
        (OrderActorType.Admin, OrderStatus.Shipped) => [OrderStatus.Delivered],
        _ => [],
    };

    public static bool IsAllowed(OrderStatus from, OrderStatus to, OrderActorType actor) => Next(from, actor).Contains(to);
}
