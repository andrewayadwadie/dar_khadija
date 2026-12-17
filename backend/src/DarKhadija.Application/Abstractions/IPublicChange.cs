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

/// <summary>Shared with the storefront: frontend/apps/storefront/app/api/revalidate accepts only these.</summary>
public static class CacheTags
{
    public const string Settings = "settings";

    public const string Home = "home";

    /// <summary>One content page, by its key.</summary>
    public static string Content(string key) => $"content:{key}";
}
