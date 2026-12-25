using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Application.Reviews;
using DarKhadija.Application.Reviews.Storefront;
using DarKhadija.Application.Settings.HomeSections;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Home;

public sealed record GetHome(Language Language) : IQuery<HomeView>;

internal sealed class GetHomeHandler(IAppDbContext db, ICacheService cache, IClock clock) : IQueryHandler<GetHome, HomeView>
{
    public async Task<Result<HomeView>> HandleAsync(GetHome query, CancellationToken cancellationToken) =>
        await cache.GetOrCreateAsync(
            query.Language == Language.En ? "home:en" : "home:ar",
            token => ReadAsync(query.Language, token),
            [CacheTags.Home, CacheTags.Catalog, CacheTags.BestSellers, CacheTags.Settings],
            TimeSpan.FromMinutes(10),
            cancellationToken);

    private async Task<HomeView> ReadAsync(Language language, CancellationToken cancellationToken)
    {
        var sections = await db.ReadVisibleSectionsAsync(language, cancellationToken);
        var showTiles = sections.Any(section => section.Type == HomeSectionType.CategoryTiles);
        var showRows = sections.Any(section => section.Type == HomeSectionType.CategoryRows);
        var (tiles, rows) = await ReadCategoriesAsync(language, showTiles, showRows, cancellationToken);
        var content = new List<HomeSectionContent>();
        foreach (var section in sections)
        {
            var item = new HomeSectionContent(section.Type, section.Title, section.Subtitle,
                section.ImageUrl, section.ButtonText, section.ButtonLink);
            switch (section.Type)
            {
                case HomeSectionType.Hero:
                case HomeSectionType.Newsletter:
                case HomeSectionType.PromoBand when !string.IsNullOrWhiteSpace(section.Title):
                    content.Add(item);
                    break;
                case HomeSectionType.BestSellers or HomeSectionType.NewIn when section.ItemCount is int count:
                    var selection = section.Type == HomeSectionType.BestSellers ? db.BestSellerIds() : NewArrivalIds();
                    var ids = await selection.Take(count).ToListAsync(cancellationToken);
                    var products = await ProductCard.ReadInOrderAsync(db, ids, language, clock.UtcNow, cancellationToken);
                    if (products.Count > 0)
                    {
                        content.Add(item with { Products = products });
                    }

                    break;
                case HomeSectionType.CategoryTiles when tiles.Count > 0:
                    content.Add(item with { Tiles = tiles });
                    break;
                case HomeSectionType.CategoryRows when rows.Count > 0:
                    content.Add(item with { Rows = rows });
                    break;
                case HomeSectionType.CustomerReviews when section.ItemCount is int count:
                    var reviews = await db.Reviews.AsNoTracking().VisibleToShoppers(db).ForHome().Take(count)
                        .ToRows(db, language).ToListAsync(cancellationToken);
                    if (reviews.Count > 0)
                    {
                        content.Add(item with { Reviews = [.. reviews.Select(row => row.In(language))] });
                    }

                    break;
            }
        }

        return new HomeView(content);
    }

    private IQueryable<int> NewArrivalIds() =>
        db.Products.AsNoTracking().VisibleToShoppers(db.Categories)
            .Where(product => product.PublishedAt != null)
            .OrderByDescending(product => product.PublishedAt).ThenByDescending(product => product.Id)
            .Select(product => product.Id);

    private sealed record RowTarget(Category Category, int Total, int[] Sources);

    private async Task<(List<HomeCategoryTile> Tiles, List<HomeCategoryRow> Rows)> ReadCategoriesAsync(
        Language language, bool showTiles, bool showRows, CancellationToken cancellationToken)
    {
        if (!showTiles && !showRows)
        {
            return ([], []);
        }

        var products = db.Products.AsNoTracking().VisibleToShoppers(db.Categories);
        var categories = await db.Categories.AsNoTracking().VisibleToShoppers()
            .OrderBy(category => category.DisplayOrder).ThenBy(category => category.Id)
            .Select(category => new
            {
                Category = category,
                OwnTotal = products.Count(product => product.CategoryId == category.Id),
            }).ToListAsync(cancellationToken);
        var tree = categories.ToLookup(item => item.Category.ParentId);
        var tiles = new List<HomeCategoryTile>();
        var targets = new List<RowTarget>();
        foreach (var item in tree[null].SelectMany(parent => tree[parent.Category.Id].Prepend(parent)))
        {
            var category = item.Category;
            var children = tree[category.Id];
            var total = item.OwnTotal + children.Sum(child => child.OwnTotal);
            if (total == 0)
            {
                continue;
            }

            if (showTiles && category.ParentId is null)
            {
                tiles.Add(new HomeCategoryTile(category.Id, category.Slug.Value, category.Name.In(language),
                    category.ImageUrl?.Value, total));
            }

            if (showRows && category.ShowOnHome)
            {
                targets.Add(new RowTarget(category, total, [category.Id, .. children.Select(child => child.Category.Id)]));
            }
        }

        return (tiles, targets.Count == 0 ? [] : await ReadRowsAsync(targets, language, cancellationToken));
    }

    private async Task<List<HomeCategoryRow>> ReadRowsAsync(
        List<RowTarget> targets, Language language, CancellationToken cancellationToken)
    {
        var products = db.Products.AsNoTracking().VisibleToShoppers(db.Categories);

        // SQL ranks each source once, even when a child contributes to both its own and its parent's row.
        // No row can use more than the maximum from one source. Apply the individual caps before loading cards.
        var sources = targets.SelectMany(target => target.Sources).Distinct().ToArray();
        var ranked = await products.Where(product => sources.Contains(product.CategoryId))
            .GroupBy(product => product.CategoryId)
            .Select(group => new
            {
                CategoryId = group.Key,
                Ids = group.OrderBy(product => product.DisplayOrder).ThenBy(product => product.Id)
                    .Take(Category.MaxHomeProductsCount).Select(product => product.Id).ToList(),
            }).ToDictionaryAsync(group => group.CategoryId, group => group.Ids, cancellationToken);
        var selections = targets.Select(target => new
        {
            target.Category,
            target.Total,
            Ids = target.Sources.SelectMany(id => ranked.GetValueOrDefault(id) ?? [])
                .Take(target.Category.HomeProductsCount).ToArray(),
        }).ToList();
        var ids = selections.SelectMany(row => row.Ids).Distinct().ToArray();
        var cards = await ProductCard.ReadAsync(db, ids, language, clock.UtcNow, cancellationToken);
        var rows = new List<HomeCategoryRow>();
        foreach (var selection in selections)
        {
            var category = selection.Category;
            var items = selection.Ids.Where(cards.ContainsKey).Select(id => cards[id]).ToList();
            if (items.Count > 0)
            {
                rows.Add(new HomeCategoryRow(new HomeCategory(category.Id, category.Slug.Value, category.Name.In(language)),
                    items, selection.Total));
            }
        }

        return rows;
    }
}
