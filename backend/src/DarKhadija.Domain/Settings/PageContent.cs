using System.Net;
using System.Text.RegularExpressions;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Settings;

/// <summary>
/// Everything on one page, in both languages. Any of it may be missing while it is a draft, so these are
/// separate texts and not LocalizedText, which needs both languages.
/// </summary>
public sealed partial record PageContent
{
    public const int MaxTitleLength = 150;
    public const int MaxBodyLength = 100_000;
    public const int MaxSeoTitleLength = SiteSettings.MaxSeoTitleLength;
    public const int MaxSeoDescriptionLength = SiteSettings.MaxSeoDescriptionLength;

    public static readonly PageContent Empty = new();

    public string? TitleAr { get; init; }

    public string? TitleEn { get; init; }

    /// <summary>Always cleaned before it gets here.</summary>
    public string? BodyHtmlAr { get; init; }

    public string? BodyHtmlEn { get; init; }

    /// <summary>The same text as the editor keeps it. Only the editor reads it, so it is never shown to shoppers.</summary>
    [NotAudited]
    public string? BodyJsonAr { get; init; }

    [NotAudited]
    public string? BodyJsonEn { get; init; }

    public WebAddress? HeroImageUrl { get; init; }

    public string? SeoTitleAr { get; init; }

    public string? SeoTitleEn { get; init; }

    public string? SeoDescriptionAr { get; init; }

    public string? SeoDescriptionEn { get; init; }

    public string? TitleIn(Language language) => language == Language.En ? TitleEn : TitleAr;

    public string? BodyHtmlIn(Language language) => language == Language.En ? BodyHtmlEn : BodyHtmlAr;

    public string? SeoTitleIn(Language language) => language == Language.En ? SeoTitleEn : SeoTitleAr;

    public string? SeoDescriptionIn(Language language) => language == Language.En ? SeoDescriptionEn : SeoDescriptionAr;

    /// <summary>What must be filled in before shoppers may see it, by field name.</summary>
    internal IEnumerable<string> MissingFields()
    {
        if (string.IsNullOrWhiteSpace(TitleAr))
        {
            yield return "titleAr";
        }

        if (string.IsNullOrWhiteSpace(TitleEn))
        {
            yield return "titleEn";
        }

        if (!HasText(BodyHtmlAr))
        {
            yield return "bodyHtmlAr";
        }

        if (!HasText(BodyHtmlEn))
        {
            yield return "bodyHtmlEn";
        }
    }

    internal IEnumerable<string> TooLongFields()
    {
        if (BodyHtmlAr?.Length > MaxBodyLength)
        {
            yield return "bodyHtmlAr";
        }

        if (BodyHtmlEn?.Length > MaxBodyLength)
        {
            yield return "bodyHtmlEn";
        }
    }

    /// <summary>An empty editor still leaves paragraphs, so the markup alone does not count.</summary>
    private static bool HasText(string? html) =>
        WebUtility.HtmlDecode(TagPattern().Replace(html ?? "", "")).Any(char.IsLetterOrDigit);

    /// <summary>A value in quotes may hold a &gt;.</summary>
    [GeneratedRegex("""<(?:"[^"]*"|'[^']*'|[^'">])*>""")]
    private static partial Regex TagPattern();
}
