using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reports;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reports;

/// <summary>What was sold by product, those that brought most first (015, US3, FR-004).</summary>
public sealed record GetProductReport(PeriodQuery Period, int Page = 1) : IQuery<ProductReport>
{
    public const int PageSize = 50;
}

/// <param name="Total">How many products were sold.</param>
/// <param name="Totals">Of all products, not only of this page.</param>
public sealed record ProductReport(DateRange Range, IReadOnlyList<ProductSales> Items, int Page, int PageSize, int Total, SoldPieces Totals);

/// <param name="IsDeleted">It is not in the shop any more, and has the name it had last.</param>
/// <inheritdoc cref="SoldPieces"/>
public sealed record ProductSales(int Id, string? NameAr, string? NameEn, bool IsDeleted, int Pieces, decimal Revenue);

/// <param name="Pieces">Delivered, without those that came back.</param>
public sealed record SoldPieces(int Pieces, decimal Revenue);

internal sealed class GetProductReportValidator : AbstractValidator<GetProductReport>
{
    public GetProductReportValidator() => RuleFor(query => query.Page).ValidPage();
}

internal sealed class GetProductReportHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetProductReport, ProductReport>
{
    public async Task<Result<ProductReport>> HandleAsync(GetProductReport query, CancellationToken cancellationToken)
    {
        var read = query.Period.Read(clock);
        if (read.IsFailure)
        {
            return read.Error;
        }

        var during = Moments.Of(read.Value.Days);
        var all = await db.Orders.AsNoTracking().Delivered().Within(during).KeptLines(db).GroupBy(_ => 1)
            .Select(lines => new
            {
                Products = lines.Select(line => line.ProductId).Distinct().Count(),
                Pieces = lines.Sum(line => line.Pieces),
                Revenue = lines.Sum(line => line.Revenue),
            })
            .SingleOrDefaultAsync(cancellationToken);
        var page = await SoldProducts.BestFirst(db, during)
            .Skip((query.Page - 1) * GetProductReport.PageSize).Take(GetProductReport.PageSize).ToListAsync(cancellationToken);
        return new ProductReport(
            DateRange.Of(read.Value.Days), page, query.Page, GetProductReport.PageSize, all?.Products ?? 0,
            new SoldPieces(all?.Pieces ?? 0, all?.Revenue ?? 0));
    }
}

internal static class SoldProducts
{
    /// <summary>
    /// The products that were delivered in this time, also those that were deleted since: those that brought most first,
    /// for the report, its file and the top products of the overview.
    /// </summary>
    public static IQueryable<ProductSales> BestFirst(IAppDbContext db, Moments during) =>
        from sold in db.Orders.AsNoTracking().Delivered().Within(during).KeptLines(db).GroupBy(line => line.ProductId)
            .Select(lines => new { Id = lines.Key, Pieces = lines.Sum(line => line.Pieces), Revenue = lines.Sum(line => line.Revenue) })
        join product in db.Products.IgnoreQueryFilters() on sold.Id equals product.Id
        orderby sold.Revenue descending, sold.Pieces descending, sold.Id
        select new ProductSales(sold.Id, product.NameAr, product.NameEn, product.IsDeleted, sold.Pieces, sold.Revenue);
}
