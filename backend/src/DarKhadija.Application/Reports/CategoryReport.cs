using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reports;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reports;

/// <summary>What was sold by category (015, US3, FR-004): the one a product is in now, not the one it was in then.</summary>
public sealed record GetCategoryReport(PeriodQuery Period) : IQuery<CategoryReport>;

/// <param name="Rows">The main categories, those that brought most first.</param>
public sealed record CategoryReport(DateRange Range, IReadOnlyList<MainCategorySales> Rows, SoldPieces Total);

/// <param name="Pieces">Also those of its subcategories.</param>
/// <param name="Children">Only those that sold something.</param>
public sealed record MainCategorySales(
    int Id, string NameAr, string NameEn, bool IsDeleted, int Pieces, decimal Revenue, IReadOnlyList<CategorySales> Children)
{
    /// <summary>Of the products that are directly in it.</summary>
    internal SoldPieces Direct { get; } =
        new(Pieces - Children.Sum(child => child.Pieces), Revenue - Children.Sum(child => child.Revenue));
}

public sealed record CategorySales(int Id, string NameAr, string NameEn, bool IsDeleted, int Pieces, decimal Revenue);

internal sealed class GetCategoryReportHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetCategoryReport, CategoryReport>
{
    public async Task<Result<CategoryReport>> HandleAsync(GetCategoryReport query, CancellationToken cancellationToken)
    {
        var read = query.Period.Read(clock);
        return read.IsFailure ? read.Error : await ReadAsync(db, read.Value.Days, cancellationToken);
    }

    internal static async Task<CategoryReport> ReadAsync(IAppDbContext db, DaySpan days, CancellationToken cancellationToken)
    {
        // Deleted products and categories count too, or this report would have less than the others.
        var sold = await (
            from line in db.Orders.AsNoTracking().Delivered().Within(Moments.Of(days)).KeptLines(db)
            join product in db.Products.IgnoreQueryFilters() on line.ProductId equals product.Id
            group line by product.CategoryId into lines
            select new { Id = lines.Key, Pieces = lines.Sum(line => line.Pieces), Revenue = lines.Sum(line => line.Revenue) })
            .ToListAsync(cancellationToken);
        var categories = await db.Categories.IgnoreQueryFilters().AsNoTracking()
            .Select(category => new { category.Id, category.ParentId, category.Name, category.IsDeleted })
            .ToDictionaryAsync(category => category.Id, cancellationToken);
        var rows = sold.GroupBy(row => categories[row.Id].ParentId ?? row.Id).Select(group =>
        {
            var main = categories[group.Key];
            return new MainCategorySales(
                main.Id, main.Name.Ar, main.Name.En, main.IsDeleted, group.Sum(row => row.Pieces), group.Sum(row => row.Revenue),
                [
                    .. group.Where(row => row.Id != main.Id).Select(row => (row, category: categories[row.Id]))
                        .Select(child => new CategorySales(
                            child.row.Id, child.category.Name.Ar, child.category.Name.En, child.category.IsDeleted, child.row.Pieces, child.row.Revenue))
                        .OrderByDescending(child => child.Revenue).ThenByDescending(child => child.Pieces).ThenBy(child => child.Id),
                ]);
        });
        return new CategoryReport(
            DateRange.Of(days),
            [.. rows.OrderByDescending(row => row.Revenue).ThenByDescending(row => row.Pieces).ThenBy(row => row.Id)],
            new SoldPieces(sold.Sum(row => row.Pieces), sold.Sum(row => row.Revenue)));
    }
}
