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
