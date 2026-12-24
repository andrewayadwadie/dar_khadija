using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions;

/// <summary>A coupon and how often it was used.</summary>
internal sealed class CountedCoupon
{
    public required Coupon Coupon { get; init; }

    public required int Uses { get; init; }
}

/// <summary>
/// The only place that counts what orders did with a coupon (012). A use is an order that was not cancelled: it is
/// stored nowhere else, so cancelling gives it back by itself.
/// </summary>
internal static class CouponUses
{
    /// <summary>The orders that used this coupon.</summary>
    public static IQueryable<Order> UsesOf(this IQueryable<Order> orders, int couponId) =>
        orders.Where(order => order.CouponId == couponId && order.Status != OrderStatus.Cancelled);

    public static IQueryable<CountedCoupon> WithUses(this IQueryable<Coupon> coupons, IAppDbContext db) =>
        coupons.Select(coupon => new CountedCoupon
        {
            Coupon = coupon,
            Uses = db.Orders.Count(order => order.CouponId == coupon.Id && order.Status != OrderStatus.Cancelled),
        });

    /// <summary>What <see cref="CouponCheck"/> asks about, and only what this coupon has a rule for.</summary>
    /// <param name="code">The one she typed. It matters only for a batch.</param>
    /// <param name="customerId">Null for a guest.</param>
    public static async Task<CouponUsage> CountAsync(
        IAppDbContext db, Coupon coupon, string code, int? customerId, CancellationToken cancellationToken)
    {
        var uses = db.Orders.UsesOf(coupon.Id);
        return new CouponUsage(
            coupon.MostUses is null ? 0 : await uses.CountAsync(cancellationToken),
            coupon.IsBatch && await uses.AnyAsync(order => order.CouponCode == code, cancellationToken),
            customerId is { } id ? await CountAsync(db, coupon, id, cancellationToken) : null);
    }

    private static async Task<CustomerCouponUsage> CountAsync(
        IAppDbContext db, Coupon coupon, int customerId, CancellationToken cancellationToken) => new(
            coupon.OnlyChosenCustomers && await db.CouponCustomers.AnyAsync(
                chosen => chosen.CouponId == coupon.Id && chosen.CustomerId == customerId, cancellationToken),
            coupon.FirstOrderOnly && await db.Orders.AnyAsync(
                order => order.CustomerId == customerId && order.Status != OrderStatus.Cancelled, cancellationToken),
            coupon.PerCustomerLimit is null
                ? 0
                : await db.Orders.UsesOf(coupon.Id).CountAsync(order => order.CustomerId == customerId, cancellationToken));
}
