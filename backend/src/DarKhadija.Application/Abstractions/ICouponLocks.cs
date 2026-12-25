using DarKhadija.Domain.Promotions;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Reads a coupon and holds its row until the transaction ends, so the last use of it is given once (012, FR-013) and
/// two admins take turns. Locks are always taken in the order customer, order, variants, coupon,
/// product rating.
/// </summary>
/// <remarks>An order that is cancelled only lowers the uses, so that needs no lock.</remarks>
public interface ICouponLocks
{
    /// <summary>Without its codes and customers, which hardly any caller needs.</summary>
    Task<Coupon?> LockAsync(int couponId, CancellationToken cancellationToken);
}
