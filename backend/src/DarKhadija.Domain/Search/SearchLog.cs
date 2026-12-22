using System.Text.RegularExpressions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Search;

/// <summary>
/// One search in the shop, for the dashboard's report (008 FR-009). It holds nothing about who searched, and
/// what is written here is never shown to shoppers.
/// </summary>
public sealed partial class SearchLog : Entity<long>
{
    public const int RetentionMonths = 12;

    private SearchLog()
    {
    }

    /// <summary>As she typed it, for the report.</summary>
    public string Query { get; private set; } = null!;

    /// <summary>The same for every way to write it, so that those count together.</summary>
    public string NormalizedQuery { get; private set; } = null!;

    /// <summary>How many products match what she typed; those of a spelling correction do not count.</summary>
    public int ResultCount { get; private set; }

    public Language Locale { get; private set; }

    public DateTime CreatedAt { get; private set; }

    /// <summary>
    /// The text to look for, or null when it must not be logged: it says nothing, or it may be someone's phone
    /// number or email address. When in doubt it is not logged.
    /// </summary>
    public static SearchPhrase? Loggable(string? typed) =>
        PhoneLike().IsMatch(typed ?? "") || EmailLike().IsMatch(typed ?? "") ? null : SearchPhrase.Parse(typed);

    /// <summary>Null when the text must not be logged (<see cref="Loggable"/>).</summary>
    public static SearchLog? Create(string? typed, int resultCount, Language locale, DateTime now) =>
        Loggable(typed) is not { } phrase
            ? null
            : new SearchLog
            {
                Query = Cut(typed!.Trim()),
                NormalizedQuery = Cut(phrase.Text),
                ResultCount = resultCount,
                Locale = locale,
                CreatedAt = now,
            };

    private static string Cut(string text) =>
        text.Length <= SearchPhrase.MaxLength ? text : text[..SearchPhrase.MaxLength].TrimEnd();

    /// <summary>
    /// Eight digits or more in any script, whatever separates them: spaces, dashes, dots, brackets, or the
    /// invisible marks that a phone puts around a copied number.
    /// </summary>
    [GeneratedRegex(@"\d(?:[\s\p{Pd}\p{Cf}.()/+_*,،]*\d){7}")]
    private static partial Regex PhoneLike();

    [GeneratedRegex(@"[^\s@]\s*[@＠]\s*[^\s@]")]
    private static partial Regex EmailLike();
}
