using DarKhadija.Domain.Catalog;

namespace DarKhadija.Application.Catalog.Products;

/// <summary>One colour and size with its stock.</summary>
public sealed record ProductVariantView(int Id, int? ColorId, int? SizeId, string? Sku, int StockQuantity, bool IsActive)
{
    internal static ProductVariantView Of(ProductVariant variant) =>
        new(variant.Id, variant.ColorId, variant.SizeId, variant.Sku, variant.StockQuantity, variant.IsActive);
}

/// <summary>One picture. <paramref name="Url"/> is the widest; each width is beside it, as -{width}.webp.</summary>
public sealed record ProductImageView(
    int Id, string Url, int Width, int Height, IReadOnlyList<int> Widths, string Lqip,
    string? AltAr, string? AltEn, int? ColorId, int DisplayOrder)
{
    internal static ProductImageView Of(ProductImage image) => new(
        image.Id, image.Url, image.Width, image.Height, image.StoredWidths, image.Lqip,
        image.AltAr, image.AltEn, image.ColorId, image.DisplayOrder);
}

/// <summary>
/// Everything about one product, for the editor. <paramref name="CostPrice"/> is null for admins without
/// catalog.write (FR-004). <paramref name="MissingForPublish"/> lists what publishing still needs.
/// </summary>
public sealed record ProductView(
    int Id, ProductStatus Status, string? NameAr, string? NameEn, string Slug,
    string? ShortDescriptionAr, string? ShortDescriptionEn, string? DescriptionHtmlAr, string? DescriptionHtmlEn,
    int CategoryId, int ProductTypeId, int AgeGroupId, int? MaterialId, int? FitId, int? SeasonId,
    decimal Price, decimal? CompareAtPrice, decimal? CostPrice,
    DateTime? PublishedAt, DateOnly? NewUntil, bool IsBestSeller, int DisplayOrder,
    string? CareAr, string? CareEn, string? ModelInfoAr, string? ModelInfoEn, string? VideoUrl, int? WeightGrams,
    string? SearchKeywordsAr, string? SearchKeywordsEn,
    string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn,
    IReadOnlyList<int> TagIds, IReadOnlyList<int> OccasionIds,
    IReadOnlyList<ProductVariantView> Variants, IReadOnlyList<ProductImageView> Images,
    IReadOnlyList<string> MissingForPublish, string RowVersion)
{
    internal static ProductView Of(Product product, bool showCost) => new(
        product.Id, product.Status, product.NameAr, product.NameEn, product.Slug.Value,
        product.ShortDescriptionAr, product.ShortDescriptionEn, product.DescriptionHtmlAr, product.DescriptionHtmlEn,
        product.CategoryId, product.ProductTypeId, product.AgeGroupId, product.MaterialId, product.FitId, product.SeasonId,
        product.Price.Amount, product.CompareAtPrice?.Amount, showCost ? product.CostPrice?.Amount : null,
        product.PublishedAt, product.NewUntil, product.IsBestSeller, product.DisplayOrder,
        product.CareAr, product.CareEn, product.ModelInfoAr, product.ModelInfoEn, product.VideoUrl?.Value, product.WeightGrams,
        product.SearchKeywordsAr, product.SearchKeywordsEn,
        product.SeoTitleAr, product.SeoTitleEn, product.SeoDescriptionAr, product.SeoDescriptionEn,
        [.. product.TagIds.Order()], [.. product.OccasionIds.Order()],
        [.. product.Variants.Where(variant => !variant.IsRetired).OrderBy(variant => variant.Id).Select(ProductVariantView.Of)],
        [.. product.Images.Select(ProductImageView.Of)],
        product.MissingForPublish(), Convert.ToHexString(product.RowVersion));
}

/// <summary>
/// What the dashboard sends to add or change a product. A draft may leave the names and descriptions empty;
/// an empty slug is made from the English name. <paramref name="RowVersion"/> is needed to change one.
/// </summary>
public sealed record ProductBody(
    string? NameAr, string? NameEn, string? Slug,
    string? ShortDescriptionAr, string? ShortDescriptionEn, string? DescriptionHtmlAr, string? DescriptionHtmlEn,
    int CategoryId, int ProductTypeId, int AgeGroupId, int? MaterialId, int? FitId, int? SeasonId,
    decimal Price, decimal? CompareAtPrice, decimal? CostPrice, DateOnly? NewUntil,
    string? CareAr, string? CareEn, string? ModelInfoAr, string? ModelInfoEn, string? VideoUrl, int? WeightGrams,
    string? SearchKeywordsAr, string? SearchKeywordsEn,
    string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn,
    IReadOnlyList<int>? TagIds, IReadOnlyList<int>? OccasionIds, string? RowVersion)
{
    public CreateProduct ToCreate() => new(
        NameAr, NameEn, Slug, ShortDescriptionAr, ShortDescriptionEn, DescriptionHtmlAr, DescriptionHtmlEn,
        CategoryId, ProductTypeId, AgeGroupId, MaterialId, FitId, SeasonId, Price, CompareAtPrice, CostPrice,
        NewUntil, CareAr, CareEn, ModelInfoAr, ModelInfoEn, VideoUrl, WeightGrams, SearchKeywordsAr,
        SearchKeywordsEn, SeoTitleAr, SeoTitleEn, SeoDescriptionAr, SeoDescriptionEn, TagIds, OccasionIds);

    public UpdateProduct ToUpdate(int id) => new(
        id, RowVersion ?? "",
        NameAr, NameEn, Slug, ShortDescriptionAr, ShortDescriptionEn, DescriptionHtmlAr, DescriptionHtmlEn,
        CategoryId, ProductTypeId, AgeGroupId, MaterialId, FitId, SeasonId, Price, CompareAtPrice, CostPrice,
        NewUntil, CareAr, CareEn, ModelInfoAr, ModelInfoEn, VideoUrl, WeightGrams, SearchKeywordsAr,
        SearchKeywordsEn, SeoTitleAr, SeoTitleEn, SeoDescriptionAr, SeoDescriptionEn, TagIds, OccasionIds);
}
