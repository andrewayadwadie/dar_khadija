using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions;

/// <summary>
/// The only way to a <see cref="CouponCheck"/> (012). It always asks the database and never a cache: switching a coupon
/// off works at once, and an order may not count uses that are old.
/// </summary>
internal static class CouponChecks
{
    /// <summary>For showing what a code gives. Placing an order needs <see cref="HoldAsync"/>.</summary>
    /// <param name="code">As <see cref="CouponCode.Clean"/> writes it.</param>
    /// <param name="customerId">Null for a guest, whose customer rules are left for the checkout.</param>
    public static async Task<CouponCheck> ReadAsync(
        IAppDbContext db, string code, int? customerId, DateTime now, CancellationToken cancellationToken)
    {
        var coupon = await db.Coupons.AsNoTracking()
            .SingleOrDefaultAsync(
                found => db.CouponCodes.Any(known => known.Code == code && known.CouponId == found.Id), cancellationToken);
        return await ForAsync(db, coupon, code, customerId, now, cancellationToken);
    }

    /// <summary>
    /// For placing an order: holds the coupon's row until the transaction ends and counts only then, so two orders
    /// never take the same last use (FR-013).
    /// </summary>
    public static async Task<CouponCheck> HoldAsync(
        IAppDbContext db, ICouponLocks locks, string code, int customerId, DateTime now, CancellationToken cancellationToken)
    {
        var id = await db.CouponCodes.Where(known => known.Code == code).Select(known => (int?)known.CouponId)
            .SingleOrDefaultAsync(cancellationToken);
        var coupon = id is { } couponId ? await locks.LockAsync(couponId, cancellationToken) : null;

        // Until an order names it, an admin can give the coupon another code, also while this one waited for its row.
        if (coupon is { IsBatch: false } && coupon.Code != code)
        {
            coupon = null;
        }

        return await ForAsync(db, coupon, code, customerId, now, cancellationToken);
    }

    private static async Task<CouponCheck> ForAsync(
        IAppDbContext db, Coupon? coupon, string code, int? customerId, DateTime now, CancellationToken cancellationToken) => new(
            code,
            coupon,
            coupon is null ? new CouponUsage(0) : await CouponUses.CountAsync(db, coupon, code, customerId, cancellationToken),
            now);
}
