namespace DarKhadija.Application.Admins.Auth;

/// <summary>
/// The browser and the system that a User-Agent header names, for the list of her sessions (016). A hint for people and
/// never a proof: a browser may call itself what it likes. What is not known stays null, and the dashboard finds the words.
/// </summary>
public sealed record UserAgentName(string? Browser, string? System)
{
    /// <summary>In this order, because most browsers also name the ones they descend from.</summary>
    private static readonly (string Mark, string Name)[] Browsers =
    [
        ("Edg/", "Edge"), ("EdgA/", "Edge"), ("EdgiOS/", "Edge"),
        ("OPR/", "Opera"), ("OPT/", "Opera"),
        ("SamsungBrowser/", "Samsung Internet"),
        ("Firefox/", "Firefox"), ("FxiOS/", "Firefox"),
        ("Chrome/", "Chrome"), ("CriOS/", "Chrome"),
        ("Safari/", "Safari"),
    ];

    /// <summary>In this order, because Android also says "Linux".</summary>
    private static readonly (string Mark, string Name)[] Systems =
    [
        ("iPhone", "iPhone"), ("iPad", "iPad"),
        ("Android", "Android"),
        ("Windows", "Windows"), ("Macintosh", "macOS"), ("CrOS", "ChromeOS"), ("Linux", "Linux"),
    ];

    public static UserAgentName Of(string? userAgent) => new(Find(Browsers, userAgent), Find(Systems, userAgent));

    private static string? Find((string Mark, string Name)[] known, string? userAgent) =>
        userAgent is null
            ? null
            : Array.Find(known, each => userAgent.Contains(each.Mark, StringComparison.Ordinal)).Name;
}
