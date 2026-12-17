namespace DarKhadija.Domain.Settings;

/// <summary>The pages an Owner can write. The keys are part of their addresses, and the list never grows by itself.</summary>
public static class PageKeys
{
    public const string About = "about";
    public const string Returns = "returns";
    public const string Delivery = "delivery";
    public const string Privacy = "privacy";
    public const string Terms = "terms";

    /// <summary>In the order the dashboard shows them.</summary>
    public static readonly IReadOnlyList<string> All = [About, Returns, Delivery, Privacy, Terms];
}
