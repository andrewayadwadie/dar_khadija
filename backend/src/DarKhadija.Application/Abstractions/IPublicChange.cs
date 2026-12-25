namespace DarKhadija.Application.Abstractions;

/// <summary>
/// A command that changes what shoppers see. When it has been saved, the cached reads with these tags are
/// cleared and the storefront is told. Implement it explicitly, so that a command which is also a request
/// body does not get a field for it.
/// </summary>
public interface IPublicChange
{
    IReadOnlyCollection<string> ChangedTags { get; }
}

/// <summary>A change to anything in GET /settings/public.</summary>
public interface IPublicSettingsChange : IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => [CacheTags.Settings];
}

/// <summary>A change to GET /home-sections.</summary>
public interface IPublicHomeChange : IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => [CacheTags.Home];
}

/// <summary>A change to catalogue data that has no page of its own, such as a lookup (004).</summary>
public interface IPublicCatalogChange : IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => [CacheTags.Catalog];
}

/// <summary>Shared with the storefront: frontend/apps/storefront/lib/tags.ts accepts only these.</summary>
public static class CacheTags
{
    public const string Settings = "settings";

    public const string Home = "home";

    /// <summary>Everything read from the catalogue: menus, listings, filters.</summary>
    public const string Catalog = "catalog";

    /// <summary>The best-sellers list, which mixes products from every category.</summary>
    public const string BestSellers = "best-sellers";

    /// <summary>Approved comments and the average over the whole shop (013).</summary>
    public const string Reviews = "reviews";

    /// <summary>One content page, by its key.</summary>
    public static string Content(string key) => $"content:{key}";

    /// <summary>One category's page and the products listed in it.</summary>
    public static string Category(int id) => FormattableString.Invariant($"category:{id}");

    /// <summary>One product's page and cards.</summary>
    public static string Product(int id) => FormattableString.Invariant($"product:{id}");
}
