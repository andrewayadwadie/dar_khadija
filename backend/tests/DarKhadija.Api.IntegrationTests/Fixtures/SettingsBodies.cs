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
