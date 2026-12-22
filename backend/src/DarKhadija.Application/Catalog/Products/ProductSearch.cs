using System.Linq.Expressions;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Catalog.Services;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog.Products;

/// <summary>
/// Keeps what a product is found by in step with the names it is built from: on every product save, and for the
/// products of a tag, colour, material or category when that is renamed. Search words are built only here:
/// Product.SearchText for the dashboard's list, the names and ProductSearchTerm rows for shoppers (008).
/// </summary>
internal static class ProductSearch
{
    /// <summary>Products of a tag.</summary>
    public static Expression<Func<Product, bool>> WithTag(int tagId) =>
        product => EF.Property<IEnumerable<ProductTag>>(product, "_tags").Any(tag => tag.TagId == tagId);

    public static Expression<Func<Product, bool>> WithColor(int colorId) =>
        product => product.Variants.Any(variant => variant.ColorId == colorId);

    public static Expression<Func<Product, bool>> WithMaterial(int materialId) =>
        product => product.MaterialId == materialId;

    public static Expression<Func<Product, bool>> InCategory(int categoryId) =>
        product => product.CategoryId == categoryId;

    /// <summary>Products with the links their words come from, as <see cref="RebuildAsync"/> needs them.</summary>
    public static IQueryable<Product> WithNames(IAppDbContext db) => db.Products
        .Include(product => product.Variants)
        .Include("_tags");

    /// <summary>Rebuilds the words of the products that match, from the names as saved now.</summary>
    public static async Task RefreshAsync(IAppDbContext db, Expression<Func<Product, bool>> affected, CancellationToken cancellationToken)
    {
        var products = await WithNames(db).Where(affected).ToListAsync(cancellationToken);
        await RebuildAsync(db, products, cancellationToken);
    }

    /// <summary>
    /// Reads the names they point to once for all of them. The products are tracked, or new and not added yet.
    /// </summary>
    public static async Task RebuildAsync(IAppDbContext db, IReadOnlyCollection<Product> products, CancellationToken cancellationToken)
    {
        if (products.Count == 0)
        {
            return;
        }

        var categoryIds = products.Select(product => product.CategoryId).Distinct().ToList();
        var materialIds = products.Where(product => product.MaterialId is not null).Select(product => product.MaterialId!.Value).Distinct().ToList();
        var tagIds = products.SelectMany(product => product.TagIds).Distinct().ToList();
        var colorIds = products.SelectMany(Colors).Distinct().ToList();

        var categories = await db.Categories.AsNoTracking().Where(category => categoryIds.Contains(category.Id))
            .Select(category => new { category.Id, category.Name }).ToDictionaryAsync(found => found.Id, found => found.Name, cancellationToken);
        var materials = await db.Materials.AsNoTracking().Where(material => materialIds.Contains(material.Id))
            .Select(material => new { material.Id, material.Name }).ToDictionaryAsync(found => found.Id, found => found.Name, cancellationToken);
        var tags = await db.Tags.AsNoTracking().Where(tag => tagIds.Contains(tag.Id))
            .Select(tag => new { tag.Id, tag.Name }).ToDictionaryAsync(found => found.Id, found => found.Name, cancellationToken);
        var colors = await db.Colors.AsNoTracking().Where(color => colorIds.Contains(color.Id))
            .Select(color => new { color.Id, color.Name }).ToDictionaryAsync(found => found.Id, found => found.Name, cancellationToken);

        // Tracked, so each product gets its own current words and only the differences are saved.
        var saved = products.Where(product => product.Id != 0).Select(product => product.Id).ToList();
        if (saved.Count > 0)
        {
            await db.ProductSearchTerms.Where(term => saved.Contains(term.ProductId)).LoadAsync(cancellationToken);
        }

        foreach (var product in products)
        {
            var source = new SearchSource(
                product.NameAr, product.NameEn, product.SearchKeywordsAr, product.SearchKeywordsEn,
                categories.GetValueOrDefault(product.CategoryId),
                product.MaterialId is { } material ? materials.GetValueOrDefault(material) : null,
                Names(product.TagIds, tags), Names(Colors(product), colors),
                product.DescriptionHtmlAr, product.DescriptionHtmlEn);
            product.UpdateSearchText(SearchTextBuilder.Build(source));
            product.UpdateSearchWords(SearchTermsBuilder.Build(source));
        }
    }

    /// <summary>The colours she offers: those of the variants still in the matrix.</summary>
    private static IEnumerable<int> Colors(Product product) => product.Variants
        .Where(variant => variant.ColorId is not null && !variant.IsRetired)
        .Select(variant => variant.ColorId!.Value)
        .Distinct();

    private static List<LocalizedText> Names(IEnumerable<int> ids, Dictionary<int, LocalizedText> names) =>
        [.. ids.Where(names.ContainsKey).Select(id => names[id])];
}
