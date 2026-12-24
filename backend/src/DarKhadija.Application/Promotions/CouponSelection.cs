using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Promotions;

namespace DarKhadija.Application.Promotions;

/// <summary>Which coupons the dashboard is looking for.</summary>
internal static class CouponSelection
{
    /// <summary>By part of the name, or by the beginning of a code however it is typed.</summary>
    public static IQueryable<Coupon> Matching(this IQueryable<Coupon> coupons, string? typed, IAppDbContext db)
    {
        if (string.IsNullOrWhiteSpace(typed))
        {
            return coupons;
        }

        var name = typed.Trim();
        var code = CouponCode.Clean(typed);
        return coupons.Where(coupon => coupon.Name.Contains(name)
            || (code != "" && db.CouponCodes.Any(known => known.CouponId == coupon.Id && known.Code.StartsWith(code))));
    }

    /// <summary>
    /// The rules of <see cref="Coupon.StatusAt"/> as a query, which a test compares for every status: a coupon has the
    /// first of them that is true.
    /// </summary>
    public static IQueryable<CountedCoupon> InStatus(this IQueryable<CountedCoupon> coupons, CouponStatus status, DateTime now)
    {
        if (status is CouponStatus.Archived)
        {
            return coupons.Where(row => row.Coupon.ArchivedAt != null);
        }

        coupons = coupons.Where(row => row.Coupon.ArchivedAt == null);
        if (status is CouponStatus.Disabled)
        {
            return coupons.Where(row => !row.Coupon.IsActive);
        }

        coupons = coupons.Where(row => row.Coupon.IsActive);
        if (status is CouponStatus.Expired)
        {
            return coupons.Where(row => row.Coupon.EndsAt <= now);
        }

        coupons = coupons.Where(row => row.Coupon.EndsAt == null || row.Coupon.EndsAt > now);
        if (status is CouponStatus.Exhausted)
        {
            return coupons.Where(row => row.Uses >= (row.Coupon.CodePrefix == null ? row.Coupon.UsageLimit : row.Coupon.CodesCount));
        }

        coupons = coupons.Where(row => row.Coupon.CodePrefix == null
            ? row.Coupon.UsageLimit == null || row.Uses < row.Coupon.UsageLimit
            : row.Uses < row.Coupon.CodesCount);
        return status is CouponStatus.Scheduled
            ? coupons.Where(row => row.Coupon.StartsAt > now)
            : coupons.Where(row => row.Coupon.StartsAt <= now);
    }
}
