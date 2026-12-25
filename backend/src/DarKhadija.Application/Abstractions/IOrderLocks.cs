using DarKhadija.Domain.Orders;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Reads an order with its lines and holds its row until the transaction ends, so her cancelling and an admin's
/// change take turns. Locks are always taken in the order customer, order, variants, coupon,
/// product rating (011 to 013).
/// </summary>
public interface IOrderLocks
{
    Task<Order?> LockAsync(int orderId, CancellationToken cancellationToken);
}
