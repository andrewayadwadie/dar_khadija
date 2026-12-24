using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Promotions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <summary>Coupons, newest first (012, US1).</summary>
/// <param name="Q">Part of a name, or the beginning of a code, also of one in a batch.</param>
/// <param name="Status">Null for all but the archived ones.</param>
public sealed record ListCoupons(string? Q, CouponStatus? Status, int Page, int PageSize) : IQuery<PagedList<CouponRow>>;

/// <summary>One row of the list.</summary>
/// <inheritdoc cref="CouponView"/>
public sealed record CouponRow(
    int Id, string Name, string? Code, string? CodePrefix, int CodesCount, CouponType Type, decimal? Value, decimal? MaxDiscount,
    CouponStatus Status, bool IsActive, DateTime StartsAt, DateTime? EndsAt, int Uses, int? UsageLimit, string Version);

internal sealed class ListCouponsValidator : AbstractValidator<ListCoupons>
{
    public ListCouponsValidator()
    {
        RuleFor(query => query.Q).MaximumLength(Coupon.MaxNameLength);
        RuleFor(query => query.Status).IsInEnum();
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class ListCouponsHandler(IAppDbContext db, IClock clock) : IQueryHandler<ListCoupons, PagedList<CouponRow>>
{
    public async Task<Result<PagedList<CouponRow>>> HandleAsync(ListCoupons query, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        var coupons = db.Coupons.AsNoTracking().Matching(query.Q, db).WithUses(db);
        coupons = query.Status is { } status ? coupons.InStatus(status, now) : coupons.Where(row => row.Coupon.ArchivedAt == null);
        var page = await coupons
            .OrderByDescending(row => row.Coupon.CreatedAt).ThenByDescending(row => row.Coupon.Id)
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);
        return new PagedList<CouponRow>([.. page.Items.Select(row => RowOf(row, now))], page.Page, page.PageSize, page.Total);
    }

    private static CouponRow RowOf(CountedCoupon row, DateTime now) => new(
        row.Coupon.Id, row.Coupon.Name, row.Coupon.Code, row.Coupon.CodePrefix, row.Coupon.CodesCount, row.Coupon.Type, row.Coupon.Value,
        row.Coupon.MaxDiscount, row.Coupon.StatusAt(now, row.Uses), row.Coupon.IsActive, row.Coupon.StartsAt, row.Coupon.EndsAt, row.Uses,
        row.Coupon.UsageLimit, Convert.ToHexString(row.Coupon.RowVersion));
}
