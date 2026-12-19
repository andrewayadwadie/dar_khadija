namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>One item of any lookup kind; each kind uses only its own fields.</summary>
public sealed record LookupBody(
    string? NameAr = null, string? NameEn = null, string? Slug = null, bool IsActive = true,
    string? Hex = null, int? MinAge = null, int? MaxAge = null, string? Code = null, string? Group = null);

public sealed record LookupOrderBody(IReadOnlyList<int> Ids);

/// <summary>A category; only the names are required.</summary>
public sealed record CategoryBody(
    string? NameAr, string? NameEn, string? Slug = null, int? ParentId = null,
    string? DescriptionAr = null, string? DescriptionEn = null, string? ImageUrl = null, string? BannerImageUrl = null,
    bool ShowOnHome = false, int? HomeProductsCount = null, bool IsActive = true,
    string? SeoTitleAr = null, string? SeoTitleEn = null, string? SeoDescriptionAr = null, string? SeoDescriptionEn = null);

public sealed record CategoryOrderItem(int Id, int? ParentId, int DisplayOrder);

/// <summary>A product: by default a complete one, ready to publish once it has a picture.</summary>
public sealed record ProductBody(
    int CategoryId, int ProductTypeId, int AgeGroupId,
    string? NameAr = "فستان سهرة", string? NameEn = "Evening dress", string? Slug = null,
    string? ShortDescriptionAr = null, string? ShortDescriptionEn = null,
    string? DescriptionHtmlAr = "<p>قماش ناعم</p>", string? DescriptionHtmlEn = "<p>Soft fabric</p>",
    int? MaterialId = null, int? FitId = null, int? SeasonId = null,
    decimal Price = 1200, decimal? CompareAtPrice = null, decimal? CostPrice = null, DateOnly? NewUntil = null,
    string? CareAr = null, string? CareEn = null, string? ModelInfoAr = null, string? ModelInfoEn = null,
    string? VideoUrl = null, int? WeightGrams = null, string? SearchKeywordsAr = null, string? SearchKeywordsEn = null,
    string? SeoTitleAr = null, string? SeoTitleEn = null, string? SeoDescriptionAr = null, string? SeoDescriptionEn = null,
    IReadOnlyList<int>? TagIds = null, IReadOnlyList<int>? OccasionIds = null, string? RowVersion = null);

public sealed record VariantRowBody(int? ColorId, int? SizeId, int StockQuantity, bool IsActive = true, string? Sku = null);

public sealed record VariantsBody(string RowVersion, IReadOnlyList<int> ColorIds, IReadOnlyList<int> SizeIds, IReadOnlyList<VariantRowBody> Rows);

public sealed record ImageOrderBody(string RowVersion, IReadOnlyList<int> Ids);

public sealed record ImageDescriptionBody(string? AltAr, string? AltEn, int? ColorId);
