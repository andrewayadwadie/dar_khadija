using DarKhadija.Domain.Catalog.Lookups;

namespace DarKhadija.Application.Catalog.Lookups;

/// <summary>
/// One item of any kind, in both languages. Sizes have a code and a group instead of names and a slug; only
/// colours have a swatch and only age groups an age range. The other fields are null. ProductCount is the
/// number of products that hold the item, deleted ones included: one above zero can't be deleted.
/// </summary>
public sealed record LookupView(
    int Id, string? NameAr, string? NameEn, string? Slug, bool IsActive, int DisplayOrder,
    string? Hex, int? MinAge, int? MaxAge, string? Code, SizeGroup? Group, int ProductCount)
{
    internal static LookupView Of(CatalogLookup lookup, int productCount = 0) => new(
        lookup.Id, lookup.Name.Ar, lookup.Name.En, lookup.Slug.Value, lookup.IsActive, lookup.DisplayOrder,
        (lookup as Color)?.Hex, (lookup as AgeGroup)?.MinAge, (lookup as AgeGroup)?.MaxAge, null, null, productCount);

    internal static LookupView Of(Size size, int productCount = 0) => new(
        size.Id, null, null, null, size.IsActive, size.DisplayOrder, null, null, null, size.Code, size.Group, productCount);
}

/// <summary>What the dashboard sends to add or change an item. Only the kind's own fields may be filled.</summary>
public sealed record LookupBody(
    string? NameAr, string? NameEn, string? Slug, bool IsActive,
    string? Hex, int? MinAge, int? MaxAge, string? Code, SizeGroup? Group)
{
    public CreateLookup ToCreate(string kind) =>
        new(kind, NameAr, NameEn, Slug, Hex, MinAge, MaxAge, Code, Group);

    public UpdateLookup ToUpdate(string kind, int id) =>
        new(kind, id, NameAr, NameEn, Slug, IsActive, Hex, MinAge, MaxAge, Code, Group);
}

/// <summary>Every item of the kind, in the new order. For sizes, every size of one group.</summary>
public sealed record LookupOrderBody(IReadOnlyList<int> Ids);
