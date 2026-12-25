using System.Text.Json.Serialization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Application.Catalog.SizeGuides;
using DarKhadija.Application.Settings.Governorates;
using DarKhadija.Application.Storefront.Categories;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

public sealed record ProductDetailImage(string Url, int Width, int Height, string Lqip, string? Alt, int? ColorId);

public sealed record ProductDetailColor(int Id, string Name, string Hex);

public sealed record ProductDetailSize(int Id, string Code);

/// <summary>What a shopper may know about a variant's stock (007 FR-002a).</summary>
public enum VariantStockStatus
{
    [JsonStringEnumMemberName("inStock")]
    InStock,

    [JsonStringEnumMemberName("low")]
    Low,

    [JsonStringEnumMemberName("out")]
    Out,
}

/// <summary>A sellable variant. <see cref="LowStockCount"/> is the only stock number shown, and only below the threshold.</summary>
public sealed record ProductDetailVariant(
    int Id, int? ColorId, int? SizeId, decimal Price, VariantStockStatus Stock,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? LowStockCount = null);

public sealed record ProductDetailTag(string Slug, string Name);

/// <param name="Stars">How many gave 1, 2, 3, 4 and 5 stars, in this order (013, FR-003).</param>
public sealed record ProductRating(decimal Average, int Count, IReadOnlyList<int> Stars);

/// <summary>The page's address in each language, as paths the storefront turns into full URLs.</summary>
public sealed record ProductAlternates(string Ar, string En);

public sealed record ProductSeo(string? Title, string? Description, string? OgImage, ProductAlternates Alternates);

public sealed record ProductSizeGuideTable(IReadOnlyList<string> Columns, IReadOnlyList<IReadOnlyList<string>> Rows);

public sealed record ProductSizeGuide(string Title, ProductSizeGuideTable Table, string? Notes);

public sealed record ProductDelivery(int MinDays, int MaxDays);

/// <summary>Everything the product page shows (007). No cost price, no quantity cap and no stock number above the threshold.</summary>
public sealed record ProductDetailView(
    int Id, string Slug, string Name, string? ShortDescription, string? DescriptionHtml,
    CategoryCrumb Category, IReadOnlyList<CategoryCrumb> Breadcrumbs,
    decimal Price, decimal? CompareAtPrice, int? DiscountPercent, string Currency,
    IReadOnlyList<ProductDetailImage> Images, string? VideoUrl,
    IReadOnlyList<ProductDetailColor> Colors, IReadOnlyList<ProductDetailSize> Sizes, IReadOnlyList<ProductDetailVariant> Variants,
    IReadOnlyList<ProductDetailTag> Tags, ProductRating Rating, bool IsBestSeller, bool IsNew, ProductSeo Seo,
    string? Material, string? Care, string? Fit, string? ModelInfo, IReadOnlyList<string> Occasions, string? Season,
    ProductSizeGuide? SizeGuide, ProductDelivery? Delivery, string? ReturnSummary,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ReturnPolicyUrl = null);

/// <summary>Either the product or, for an old slug of a visible product, the slug it has now.</summary>
public sealed record ProductDetailAnswer(ProductDetailView? Product, string? RedirectTo);

public sealed record GetProductDetail(Language Language, string Slug) : IQuery<ProductDetailAnswer>;

internal sealed class GetProductDetailValidator : AbstractValidator<GetProductDetail>
{
    public GetProductDetailValidator() =>
        RuleFor(query => query.Slug).Must(slug => Slug.Create(slug).IsSuccess).WithMessage("Use the product's slug.");
}

internal sealed class GetProductDetailHandler(IAppDbContext db, ICacheService cache, IClock clock)
    : IQueryHandler<GetProductDetail, ProductDetailAnswer>
{
    public async Task<Result<ProductDetailAnswer>> HandleAsync(GetProductDetail query, CancellationToken cancellationToken)
    {
        // Every product and category save sends `catalog`, which also covers a slug that is unknown now and taken later.
        var slug = Slug.Create(query.Slug).Value;
        var place = await cache.GetOrCreateAsync(
            $"product-slug:{slug.Value}",
            token => FindAsync(slug, token),
            [CacheTags.Catalog],
            cancellationToken);
        if (place.RedirectTo is { } current)
        {
            return new ProductDetailAnswer(null, current);
        }

        if (place.Id is not { } id)
        {
            return CatalogErrors.ProductNotFound;
        }

        var lang = query.Language == Language.En ? "en" : "ar";
        var found = await cache.GetOrCreateAsync(
            FormattableString.Invariant($"product-detail:v3:{id}:{lang}"),
            token => ReadAsync(id, query.Language, token),
            [CacheTags.Product(id), CacheTags.Catalog, CacheTags.Settings],
            cancellationToken);
        return found.Value is { } view ? new ProductDetailAnswer(view, null) : CatalogErrors.ProductNotFound;
    }

    private async Task<ProductPlace> FindAsync(Slug slug, CancellationToken cancellationToken)
    {
        // The qualified by-slug route resolves every word, including the grandfathered best-sellers and cards.
        var visible = db.Products.AsNoTracking().VisibleToShoppers(db.Categories);
        var id = await visible.Where(product => product.Slug == slug).Select(product => (int?)product.Id)
            .SingleOrDefaultAsync(cancellationToken);
        if (id is not null)
        {
            return new ProductPlace(id, null);
        }

        var moved = await (
            from redirect in db.SlugRedirects.AsNoTracking()
            where redirect.Owner == SlugOwner.Product && redirect.OldSlug == slug
            join product in visible on redirect.EntityId equals product.Id
            orderby redirect.Id descending
            select product.Slug).FirstOrDefaultAsync(cancellationToken);
        return new ProductPlace(null, moved?.Value);
    }

    private async Task<ProductDetailLookup> ReadAsync(int id, Language language, CancellationToken cancellationToken)
    {
        var product = await db.Products.AsNoTracking().VisibleToShoppers(db.Categories)
            .Include(item => item.Variants)
            .Include(item => item.Rating)
            .Include("_tags")
            .Include("_occasions")
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        var sellable = product?.Variants.Where(variant => variant.IsActive && !variant.IsRetired)
            .OrderBy(variant => variant.Id).ToList();
        if (product is null || sellable is not { Count: > 0 })
        {
            return new ProductDetailLookup(null);
        }

        var english = language == Language.En;
        var shipping = await db.SiteSettings.Select(settings => new
        {
            settings.LowStockThreshold,
            ReturnSummary = english ? settings.ReturnSummaryEn : settings.ReturnSummaryAr,
        }).SingleAsync(cancellationToken);
        var threshold = shipping.LowStockThreshold;
        var category = await db.Categories.AsNoTracking().SingleAsync(item => item.Id == product.CategoryId, cancellationToken);
        var parent = category.ParentId is { } parentId
            ? await db.Categories.AsNoTracking().SingleAsync(item => item.Id == parentId, cancellationToken)
            : null;

        var colorIds = sellable.Select(variant => variant.ColorId).OfType<int>().ToHashSet();
        var sizeIds = sellable.Select(variant => variant.SizeId).OfType<int>().ToHashSet();
        var tagIds = product.TagIds.ToHashSet();
        var colors = await db.Colors.AsNoTracking().Where(color => colorIds.Contains(color.Id))
            .OrderBy(color => color.DisplayOrder).ThenBy(color => color.Id)
            .Select(color => new ProductDetailColor(color.Id, english ? color.Name.En : color.Name.Ar, color.Hex))
            .ToListAsync(cancellationToken);
        var sizes = await db.Sizes.AsNoTracking().Where(size => sizeIds.Contains(size.Id))
            .OrderBy(size => size.DisplayOrder).ThenBy(size => size.Id)
            .Select(size => new ProductDetailSize(size.Id, size.Code))
            .ToListAsync(cancellationToken);
        var tags = await db.Tags.AsNoTracking().Where(tag => tagIds.Contains(tag.Id) && tag.IsActive)
            .OrderBy(tag => tag.DisplayOrder).ThenBy(tag => tag.Id)
            .Select(tag => new ProductDetailTag(tag.Slug.Value, english ? tag.Name.En : tag.Name.Ar))
            .ToListAsync(cancellationToken);

        var price = product.Price.Amount;
        var today = CairoTime.DateAt(clock.UtcNow);
        var badges = ProductBadges.For(price, product.CompareAtPrice?.Amount, product.NewUntil, today, product.IsBestSeller, threshold,
            [.. sellable.Select(variant => new VariantStock(variant.Id, variant.StockQuantity, variant.IsActive, variant.IsRetired))]);
        // Pictures are read on their own so the variant matrix never multiplies them and their blur previews.
        var images = await db.ProductImages.AsNoTracking().Where(image => image.ProductId == product.Id)
            .OrderBy(image => image.DisplayOrder).ThenBy(image => image.Id)
            .Select(image => new ProductDetailImage(
                image.Url, image.Width, image.Height, image.Lqip, english ? image.AltEn : image.AltAr, image.ColorId))
            .ToListAsync(cancellationToken);
        var slug = product.Slug.Value;
        var rating = product.Rating;
        List<CategoryCrumb> breadcrumbs = [.. new[] { parent, category }.OfType<Category>()
            .Select(item => new CategoryCrumb(item.Id, item.Slug.Value, item.Name.In(language)))];

        var material = await NameAsync(db.Materials, product.MaterialId, english, cancellationToken);
        var fit = await NameAsync(db.Fits, product.FitId, english, cancellationToken);
        var season = await NameAsync(db.Seasons, product.SeasonId, english, cancellationToken);
        var occasionIds = product.OccasionIds;
        var occasions = occasionIds.Count == 0 ? [] : await db.Occasions.AsNoTracking()
            .Where(occasion => occasionIds.Contains(occasion.Id))
            .OrderBy(occasion => occasion.DisplayOrder).ThenBy(occasion => occasion.Id)
            .Select(occasion => english ? occasion.Name.En : occasion.Name.Ar)
            .ToListAsync(cancellationToken);
        var guide = await db.FindProductSizeGuideAsync(category.Id, parent?.Id, product.ProductTypeId, cancellationToken);
        // Active governorates always have both delivery days (Governorate.Change).
        var delivery = await db.Governorates.AsNoTracking().ServingShoppers()
            .GroupBy(_ => 1)
            .Select(group => new ProductDelivery(group.Min(item => item.DeliveryDaysMin!.Value),
                group.Max(item => item.DeliveryDaysMax!.Value)))
            .SingleOrDefaultAsync(cancellationToken);
        var returnsPublished = await db.ContentPages
            .AnyAsync(page => page.Key == PageKeys.Returns && page.PublishedAt != null, cancellationToken);

        var view = new ProductDetailView(
            product.Id, slug, (english ? product.NameEn : product.NameAr)!,
            Text(english ? product.ShortDescriptionEn : product.ShortDescriptionAr),
            Text(english ? product.DescriptionHtmlEn : product.DescriptionHtmlAr),
            breadcrumbs[^1], breadcrumbs,
            price, product.CompareAtPrice?.Amount, badges.DiscountPercent, "EGP",
            images, product.VideoUrl?.Value,
            colors, sizes, [.. sellable.Select(variant => Variant(variant, price, threshold))],
            tags, new ProductRating(rating.Average, rating.Count, [rating.Star1, rating.Star2, rating.Star3, rating.Star4, rating.Star5]),
            product.IsBestSeller, product.NewUntil >= today,
            new ProductSeo(
                Text(english ? product.SeoTitleEn : product.SeoTitleAr),
                Text(english ? product.SeoDescriptionEn : product.SeoDescriptionAr),
                images.FirstOrDefault()?.Url,
                new ProductAlternates($"/ar/p/{slug}", $"/en/p/{slug}")),
            material, Text(english ? product.CareEn : product.CareAr), fit,
            Text(english ? product.ModelInfoEn : product.ModelInfoAr), occasions, season,
            guide is null ? null : new ProductSizeGuide(guide.Title.In(language),
                new ProductSizeGuideTable([.. guide.Table.Columns.Select(column => english ? column.HeaderEn : column.HeaderAr)],
                    guide.Table.Rows),
                english ? guide.NotesEn : guide.NotesAr),
            delivery, shipping.ReturnSummary, returnsPublished ? $"/{(english ? "en" : "ar")}/policies/{PageKeys.Returns}" : null);
        return new ProductDetailLookup(view);
    }

    private static Task<string?> NameAsync<T>(
        IQueryable<T> lookups, int? id, bool english, CancellationToken cancellationToken) where T : CatalogLookup =>
        id is null ? Task.FromResult<string?>(null) : lookups.Where(item => item.Id == id)
            .Select(item => english ? item.Name.En : item.Name.Ar)
            .SingleOrDefaultAsync(cancellationToken);

    private static ProductDetailVariant Variant(ProductVariant variant, decimal price, int threshold) =>
        variant.LowStockCount(threshold) is { } low
            ? new ProductDetailVariant(variant.Id, variant.ColorId, variant.SizeId, price, VariantStockStatus.Low, low)
            : new ProductDetailVariant(variant.Id, variant.ColorId, variant.SizeId, price,
                variant.StockQuantity > 0 ? VariantStockStatus.InStock : VariantStockStatus.Out);

    private static string? Text(string? value) => string.IsNullOrWhiteSpace(value) ? null : value;

    private sealed record ProductPlace(int? Id, string? RedirectTo);

    private sealed record ProductDetailLookup(ProductDetailView? Value);
}
