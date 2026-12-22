using System.ComponentModel;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

internal sealed record FilterOption(int Id, string Slug, string NameAr, string NameEn, string? Hex = null)
{
    public string Name(Language language) => language == Language.En ? NameEn : NameAr;
}

internal sealed record FilterCategory(int Id, int? ParentId, string Slug, string NameAr, string NameEn)
{
    public string Name(Language language) => language == Language.En ? NameEn : NameAr;
}

internal sealed record FilterSize(int Id, string Code);

/// <summary>
/// Everything a shopper can filter by, in dashboard order: the active lookups and the visible categories. Read
/// once and shared, because every listing needs the ids behind the slugs in its address.
/// </summary>
/// <param name="Categories">Each main category, followed by its children.</param>
[ImmutableObject(true)]
internal sealed record FilterOptions(
    IReadOnlyList<FilterCategory> Categories, IReadOnlyList<FilterOption> Types, IReadOnlyList<FilterOption> Ages,
    IReadOnlyList<FilterOption> Colors, IReadOnlyList<FilterSize> Sizes, IReadOnlyList<FilterOption> Materials,
    IReadOnlyList<FilterOption> Occasions, IReadOnlyList<FilterOption> Seasons, IReadOnlyList<FilterOption> Fits)
{
    public static Task<FilterOptions> GetAsync(IAppDbContext db, ICacheService cache, CancellationToken cancellationToken) =>
        cache.GetOrCreateAsync("products:filter-options", token => ReadAsync(db, token), [CacheTags.Catalog], cancellationToken);

    /// <summary>The ids of these slugs. One that is unknown or inactive has none, so it finds nothing.</summary>
    public static List<int> Ids(IReadOnlyList<FilterOption> options, IReadOnlyList<string> slugs) =>
        [.. options.Where(option => slugs.Contains(option.Slug)).Select(option => option.Id)];

    /// <summary>The same code may stand in more than one size group.</summary>
    public List<int> SizeIds(IReadOnlyList<string> codes)
    {
        var chosen = codes.Select(Size.Normalize).ToHashSet(StringComparer.Ordinal);
        return [.. Sizes.Where(size => chosen.Contains(size.Code)).Select(size => size.Id)];
    }

    /// <summary>These categories and their children.</summary>
    public List<int> CategoryIds(IReadOnlyList<string> slugs)
    {
        var chosen = Categories.Where(category => slugs.Contains(category.Slug)).Select(category => category.Id).ToHashSet();
        return [.. Categories
            .Where(category => chosen.Contains(category.Id) || (category.ParentId is { } parent && chosen.Contains(parent)))
            .Select(category => category.Id)];
    }

    private static async Task<FilterOptions> ReadAsync(IAppDbContext db, CancellationToken cancellationToken)
    {
        var categories = await db.Categories.AsNoTracking().VisibleToShoppers()
            .OrderBy(category => category.DisplayOrder).ThenBy(category => category.Id)
            .Select(category => new { category.Id, category.ParentId, category.Slug, category.Name })
            .ToListAsync(cancellationToken);
        var byParent = categories
            .Select(row => new FilterCategory(row.Id, row.ParentId, row.Slug.Value, row.Name.Ar, row.Name.En))
            .ToLookup(category => category.ParentId);
        var colors = await db.Colors.AsNoTracking().Where(color => color.IsActive)
            .OrderBy(color => color.DisplayOrder).ThenBy(color => color.Id)
            .Select(color => new { color.Id, color.Slug, color.Name, color.Hex })
            .ToListAsync(cancellationToken);
        var sizes = await db.Sizes.AsNoTracking().Where(size => size.IsActive)
            .OrderBy(size => size.Group).ThenBy(size => size.DisplayOrder).ThenBy(size => size.Id)
            .Select(size => new FilterSize(size.Id, size.Code))
            .ToListAsync(cancellationToken);
        return new FilterOptions(
            [.. byParent[null].SelectMany(main => byParent[main.Id].Prepend(main))],
            await ReadAsync(db.ProductTypes, cancellationToken),
            await ReadAsync(db.AgeGroups, cancellationToken),
            [.. colors.Select(color => new FilterOption(color.Id, color.Slug.Value, color.Name.Ar, color.Name.En, color.Hex))],
            sizes,
            await ReadAsync(db.Materials, cancellationToken),
            await ReadAsync(db.Occasions, cancellationToken),
            await ReadAsync(db.Seasons, cancellationToken),
            await ReadAsync(db.Fits, cancellationToken));
    }

    private static async Task<IReadOnlyList<FilterOption>> ReadAsync<T>(DbSet<T> lookups, CancellationToken cancellationToken)
        where T : CatalogLookup
    {
        var rows = await lookups.AsNoTracking().Where(lookup => lookup.IsActive)
            .OrderBy(lookup => lookup.DisplayOrder).ThenBy(lookup => lookup.Id)
            .Select(lookup => new { lookup.Id, lookup.Slug, lookup.Name })
            .ToListAsync(cancellationToken);
        return [.. rows.Select(row => new FilterOption(row.Id, row.Slug.Value, row.Name.Ar, row.Name.En))];
    }
}
