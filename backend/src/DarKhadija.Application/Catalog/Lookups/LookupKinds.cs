using System.Collections.Frozen;

namespace DarKhadija.Application.Catalog.Lookups;

/// <summary>The lists the product form picks from. Size guides have their own routes (US4).</summary>
public enum LookupKind
{
    ProductTypes,
    AgeGroups,
    Colors,
    Sizes,
    Tags,
    Materials,
    Occasions,
    Seasons,
    Fits,
}

internal static class LookupKinds
{
    /// <summary>As they appear in /admin/lookups/{kind}.</summary>
    private static readonly FrozenDictionary<string, LookupKind> ByRouteName = new Dictionary<string, LookupKind>
    {
        ["product-types"] = LookupKind.ProductTypes,
        ["age-groups"] = LookupKind.AgeGroups,
        ["colors"] = LookupKind.Colors,
        ["sizes"] = LookupKind.Sizes,
        ["tags"] = LookupKind.Tags,
        ["materials"] = LookupKind.Materials,
        ["occasions"] = LookupKind.Occasions,
        ["seasons"] = LookupKind.Seasons,
        ["fits"] = LookupKind.Fits,
    }.ToFrozenDictionary(StringComparer.Ordinal);

    public static bool TryParse(string? routeName, out LookupKind kind) =>
        ByRouteName.TryGetValue(routeName ?? "", out kind);

    public static bool IsKnown(string? routeName) => TryParse(routeName, out _);

    public static bool Is(string? routeName, LookupKind expected) => TryParse(routeName, out var kind) && kind == expected;
}
