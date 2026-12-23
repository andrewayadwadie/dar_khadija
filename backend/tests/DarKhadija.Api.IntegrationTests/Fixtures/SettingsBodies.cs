namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>What the dashboard sends. Records, so that a test changes only the field it is about.</summary>
public sealed record PhoneBody(
    string LabelAr, string LabelEn, string Number, bool IsWhatsApp, bool IsPrimaryWhatsApp, int? Id = null);

public sealed record LinkBody(string Platform, string Url, bool IsActive, int? Id = null);

public sealed record ContactBody(
    string? BrandEmail = null, string? AddressAr = null, string? AddressEn = null, string? MapUrl = null,
    string? WorkingHoursAr = null, string? WorkingHoursEn = null, int Version = 1)
{
    public IReadOnlyList<PhoneBody?>? Phones { get; init; } = [];

    public IReadOnlyList<LinkBody?>? SocialLinks { get; init; } = [];
}

public sealed record SeoBody(
    string? TitleAr = null, string? TitleEn = null, string? DescriptionAr = null, string? DescriptionEn = null,
    string? DefaultImageUrl = null, int Version = 1);

public sealed record PageBody(
    string? TitleAr = null, string? TitleEn = null, string? BodyHtmlAr = null, string? BodyHtmlEn = null,
    string? BodyJsonAr = null, string? BodyJsonEn = null, string? HeroImageUrl = null,
    string? SeoTitleAr = null, string? SeoTitleEn = null, string? SeoDescriptionAr = null, string? SeoDescriptionEn = null,
    string? Version = null);

public sealed record GovernorateBody(
    int Id, decimal? ShippingFee = null, int? DeliveryDaysMin = null, int? DeliveryDaysMax = null, bool IsActive = false);

/// <summary>The shipping tab. <see cref="Governorates"/> is every governorate, in the order shoppers see.</summary>
public sealed record ShippingBody(decimal? FreeShippingThreshold = null, int LowStockThreshold = 5, int Version = 1,
    string? ReturnSummaryAr = null, string? ReturnSummaryEn = null, decimal? MaxOrderTotal = null, int MaxOpenOrders = 3)
{
    public IReadOnlyList<GovernorateBody?>? Governorates { get; init; } = [];
}

public sealed record AnnouncementBody(
    string? TextAr = null, string? TextEn = null, string? Link = null, bool IsActive = false,
    DateTime? StartsAt = null, DateTime? EndsAt = null, int Version = 1);

/// <summary>One home section as the dashboard sends it. Only the fields of its own type may be filled in.</summary>
public sealed record HomeSectionBody(
    int Id, bool IsVisible, string Version,
    string? TitleAr = null, string? TitleEn = null, string? SubtitleAr = null, string? SubtitleEn = null,
    string? ImageUrl = null, string? ButtonTextAr = null, string? ButtonTextEn = null, string? ButtonLink = null,
    int? ItemCount = null);

/// <summary>The home sections tab: every section, in the order shoppers see.</summary>
public sealed record HomeSectionsBody(IReadOnlyList<HomeSectionBody?>? Sections);
