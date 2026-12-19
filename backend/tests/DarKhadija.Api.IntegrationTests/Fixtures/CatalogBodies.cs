namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>One item of any lookup kind; each kind uses only its own fields.</summary>
public sealed record LookupBody(
    string? NameAr = null, string? NameEn = null, string? Slug = null, bool IsActive = true,
    string? Hex = null, int? MinAge = null, int? MaxAge = null, string? Code = null, string? Group = null);

public sealed record LookupOrderBody(IReadOnlyList<int> Ids);
