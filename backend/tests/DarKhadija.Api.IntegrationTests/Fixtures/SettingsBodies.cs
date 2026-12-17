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
public sealed record ShippingBody(decimal? FreeShippingThreshold = null, int LowStockThreshold = 5, int Version = 1)
{
    public IReadOnlyList<GovernorateBody?>? Governorates { get; init; } = [];
}
