using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Application.Orders;
using DarKhadija.Application.Promotions;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reports;

/// <summary>What brought most in a period, by delivered revenue (015, US1).</summary>
public sealed record GetOverviewTop(PeriodQuery Period) : IQuery<OverviewTop>
{
    public const int MaxRows = 5;
}

public sealed record OverviewTop(DateRange Range, IReadOnlyList<TopProduct> Products, IReadOnlyList<TopCoupon> Coupons);

/// <param name="Cover">Its first picture, as in the list of products.</param>
/// <param name="IsDeleted">It is not in the shop any more, and has the name it had last.</param>
/// <param name="Pieces">Without those that came back.</param>
public sealed record TopProduct(int Id, string? NameAr, string? NameEn, ProductImageView? Cover, bool IsDeleted, int Pieces, decimal Revenue);

/// <param name="Code">Of a batch what all of its codes begin with.</param>
/// <param name="Orders">Those that were delivered.</param>
/// <param name="DiscountTotal">On the pieces she kept, and the delivery that the shop paid for.</param>
public sealed record TopCoupon(int Id, string Code, bool IsBatch, int Orders, decimal DiscountTotal, decimal Revenue);

internal sealed class GetOverviewTopHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetOverviewTop, OverviewTop>
{
    public async Task<Result<OverviewTop>> HandleAsync(GetOverviewTop query, CancellationToken cancellationToken)
    {
        var read = query.Period.Read(clock);
        if (read.IsFailure)
        {
            return read.Error;
        }

        var during = Moments.Of(read.Value.Days);
        var coupons = await CouponUses.DeliveredAsync(db, during, GetOverviewTop.MaxRows, cancellationToken);
        return new OverviewTop(
            DateRange.Of(read.Value.Days), await ProductsAsync(during, cancellationToken),
            [.. coupons.Select(coupon => new TopCoupon(
                coupon.Id, coupon.Code, coupon.IsBatch, coupon.Orders, coupon.Figures.DiscountTotal, coupon.Figures.Revenue))]);
    }

    private async Task<IReadOnlyList<TopProduct>> ProductsAsync(Moments during, CancellationToken cancellationToken)
    {
        var sold = await db.Orders.AsNoTracking().Delivered().Within(during).KeptLines(db).GroupBy(line => line.ProductId)
            .Select(lines => new { Id = lines.Key, Pieces = lines.Sum(line => line.Pieces), Revenue = lines.Sum(line => line.Revenue) })
            .OrderByDescending(product => product.Revenue).ThenByDescending(product => product.Pieces).ThenBy(product => product.Id)
            .Take(GetOverviewTop.MaxRows).ToListAsync(cancellationToken);
        int[] ids = [.. sold.Select(product => product.Id)];
        var products = await db.Products.IgnoreQueryFilters().AsNoTracking().Where(product => ids.Contains(product.Id))
            .Select(product => new
            {
                product.Id,
                product.NameAr,
                product.NameEn,
                product.IsDeleted,
                Cover = db.ProductImages.Where(image => image.ProductId == product.Id)
                    .OrderBy(image => image.DisplayOrder).ThenBy(image => image.Id).FirstOrDefault(),
            })
            .ToDictionaryAsync(product => product.Id, cancellationToken);
        return
        [
            .. sold.Select(row => (row, product: products[row.Id])).Select(found => new TopProduct(
                found.row.Id, found.product.NameAr, found.product.NameEn,
                found.product.Cover is null ? null : ProductImageView.Of(found.product.Cover), found.product.IsDeleted,
                found.row.Pieces, found.row.Revenue)),
        ];
    }
}
