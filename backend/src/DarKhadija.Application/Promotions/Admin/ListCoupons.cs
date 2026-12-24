using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Promotions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

public enum CouponSort
{
    Newest,

    /// <summary>The next one to end first; then those without an end, and last those that are over.</summary>
    EndsSoon,
    MostUsed,
}

/// <summary>Coupons with what they did (012, US1, US4).</summary>
/// <param name="Q">Part of a name, or the beginning of a code, also of one in a batch.</param>
/// <param name="Status">Null for all but the archived ones.</param>
public sealed record ListCoupons(string? Q, CouponStatus? Status, CouponType? Type, CouponSort Sort, int Page, int PageSize)
    : IQuery<PagedList<CouponRow>>;

/// <summary>One row of the list.</summary>
/// <inheritdoc cref="CouponView"/>
/// <param name="DiscountTotal">As in <see cref="CouponReport"/>, like the revenue.</param>
public sealed record CouponRow(
    int Id, string Name, string? Code, string? CodePrefix, int CodesCount, CouponType Type, decimal? Value, decimal? MaxDiscount,
    CouponStatus Status, bool IsActive, DateTime StartsAt, DateTime? EndsAt, int Uses, int? UsageLimit,
    decimal DiscountTotal, decimal Revenue, string Version);

internal sealed class ListCouponsValidator : AbstractValidator<ListCoupons>
{
    public ListCouponsValidator()
    {
        RuleFor(query => query.Q).MaximumLength(Coupon.MaxNameLength);
        RuleFor(query => query.Status).IsInEnum();
        RuleFor(query => query.Type).IsInEnum();
        RuleFor(query => query.Sort).IsInEnum();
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
        if (query.Type is { } type)
        {
            coupons = coupons.Where(row => row.Coupon.Type == type);
        }

        var page = await Sorted(coupons, query.Sort, now).ToPageAsync(query.Page, query.PageSize, cancellationToken);
        var figures = await CouponUses.FiguresAsync(db, [.. page.Items.Select(row => row.Coupon.Id)], cancellationToken);
        return new PagedList<CouponRow>(
            [.. page.Items.Select(row => RowOf(row, figures.GetValueOrDefault(row.Coupon.Id, CouponFigures.None), now))],
            page.Page, page.PageSize, page.Total);
    }

    private static IQueryable<CountedCoupon> Sorted(IQueryable<CountedCoupon> coupons, CouponSort sort, DateTime now) => (sort switch
    {
        CouponSort.EndsSoon => coupons
            .OrderBy(row => row.Coupon.EndsAt == null ? 1 : row.Coupon.EndsAt > now ? 0 : 2)
            .ThenBy(row => row.Coupon.EndsAt > now ? row.Coupon.EndsAt : null)
            .ThenByDescending(row => row.Coupon.EndsAt),
        CouponSort.MostUsed => coupons.OrderByDescending(row => row.Uses).ThenByDescending(row => row.Coupon.CreatedAt),
        _ => coupons.OrderByDescending(row => row.Coupon.CreatedAt),
    }).ThenByDescending(row => row.Coupon.Id);

    private static CouponRow RowOf(CountedCoupon row, CouponFigures figures, DateTime now) => new(
        row.Coupon.Id, row.Coupon.Name, row.Coupon.Code, row.Coupon.CodePrefix, row.Coupon.CodesCount, row.Coupon.Type, row.Coupon.Value,
        row.Coupon.MaxDiscount, row.Coupon.StatusAt(now, row.Uses), row.Coupon.IsActive, row.Coupon.StartsAt, row.Coupon.EndsAt, row.Uses,
        row.Coupon.UsageLimit, figures.DiscountTotal, figures.Revenue, Convert.ToHexString(row.Coupon.RowVersion));
}
