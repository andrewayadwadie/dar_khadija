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

/// <summary>What a coupon cost and brought, without the orders that were cancelled and the lines that came back (012, FR-006).</summary>
/// <param name="LineDiscount">The shares of the lines she kept.</param>
/// <param name="ShippingDiscount">The delivery that the shop paid for, unless the whole order came back.</param>
/// <param name="Revenue">What the lines she kept cost after the discount, without delivery.</param>
internal sealed record CouponFigures(decimal LineDiscount, decimal ShippingDiscount, decimal Revenue)
{
    public static readonly CouponFigures None = new(0, 0, 0);

    public decimal DiscountTotal => LineDiscount + ShippingDiscount;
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

    /// <summary>What decides whether a coupon may still change or be deleted. Only with its row held is it still true when that is saved.</summary>
    public static async Task<CouponUse> UseOfAsync(IAppDbContext db, int couponId, CancellationToken cancellationToken) => new(
        await db.Orders.AnyAsync(order => order.CouponId == couponId, cancellationToken),
        await db.Orders.UsesOf(couponId).CountAsync(cancellationToken));

    /// <summary>A coupon without any use has no entry.</summary>
    public static async Task<IReadOnlyDictionary<int, CouponFigures>> FiguresAsync(
        IAppDbContext db, IReadOnlyCollection<int> couponIds, CancellationToken cancellationToken)
    {
        if (couponIds.Count == 0)
        {
            return new Dictionary<int, CouponFigures>();
        }

        var uses = db.Orders.AsNoTracking()
            .Where(order => order.CouponId != null && couponIds.Contains(order.CouponId.Value) && order.Status != OrderStatus.Cancelled);
        var kept = await uses
            .SelectMany(order => order.Items, (order, item) => new { order.CouponId, item.LineTotal, item.Discount, item.ReturnedAt })
            .Where(line => line.ReturnedAt == null)
            .GroupBy(line => line.CouponId)
            .Select(lines => new { CouponId = lines.Key!.Value, Total = lines.Sum(line => line.LineTotal), Discount = lines.Sum(line => line.Discount) })
            .ToDictionaryAsync(lines => lines.CouponId, cancellationToken);
        var waived = await uses
            .Where(order => order.Status != OrderStatus.Returned && order.ShippingDiscount > 0)
            .GroupBy(order => order.CouponId)
            .Select(orders => new { CouponId = orders.Key!.Value, Fees = orders.Sum(order => order.ShippingDiscount) })
            .ToDictionaryAsync(orders => orders.CouponId, orders => orders.Fees, cancellationToken);

        // Free delivery is waived only for an order with lines, so nothing is in the second alone.
        return kept.ToDictionary(
            entry => entry.Key,
            entry => new CouponFigures(entry.Value.Discount, waived.GetValueOrDefault(entry.Key), entry.Value.Total - entry.Value.Discount));
    }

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
