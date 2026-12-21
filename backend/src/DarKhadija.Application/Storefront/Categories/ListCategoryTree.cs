using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Categories;

public sealed record PublicCategory(
    int Id, string Slug, string Name, string? ImageUrl, int Total, IReadOnlyList<PublicCategory> Children);

public sealed record ListCategoryTree(Language Language) : IQuery<IReadOnlyList<PublicCategory>>;

internal sealed class ListCategoryTreeHandler(IAppDbContext db, ICacheService cache)
    : IQueryHandler<ListCategoryTree, IReadOnlyList<PublicCategory>>
{
    public async Task<Result<IReadOnlyList<PublicCategory>>> HandleAsync(ListCategoryTree query, CancellationToken cancellationToken) =>
        Result.Success(await cache.GetOrCreateAsync(
            query.Language == Language.En ? "categories:en" : "categories:ar",
            token => ReadAsync(query.Language, token),
            [CacheTags.Catalog],
            TimeSpan.FromMinutes(10),
            cancellationToken));

    private async Task<IReadOnlyList<PublicCategory>> ReadAsync(Language language, CancellationToken cancellationToken)
    {
        var products = db.Products.AsNoTracking().VisibleToShoppers(db.Categories);
        var categories = await db.Categories.AsNoTracking().VisibleToShoppers()
            .OrderBy(category => category.DisplayOrder).ThenBy(category => category.Id)
            .Select(category => new
            {
                Category = category,
                Total = products.Count(product => product.CategoryId == category.Id),
            }).ToListAsync(cancellationToken);

        var byParent = categories.ToLookup(row => row.Category.ParentId);
        return [.. byParent[null].Select(row =>
        {
            var parent = row.Category;
            var children = byParent[parent.Id].Select(child => new PublicCategory(
                child.Category.Id, child.Category.Slug.Value, child.Category.Name.In(language),
                child.Category.ImageUrl?.Value, child.Total, [])).ToList();
            return new PublicCategory(parent.Id, parent.Slug.Value, parent.Name.In(language),
                parent.ImageUrl?.Value, row.Total + children.Sum(child => child.Total), children);
        })];
    }
}
