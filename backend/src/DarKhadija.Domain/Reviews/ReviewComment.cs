using System.Text.RegularExpressions;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Reviews;

/// <summary>What she wrote, as plain text without links (013, FR-001). It is shown as text, never as HTML.</summary>
public sealed partial record ReviewComment
{
    public const int MaxLength = 1000;

    /// <summary>
    /// The endings that make a word before a full stop an address. Few enough that a missing space after a sentence
    /// ("nice.Thanks") is hardly ever one.
    /// </summary>
    private const string Endings =
        "com|net|org|info|biz|xyz|shop|store|online|site|link|app|me|ly|io|co|gl|eg|ae|sa";

    private ReviewComment(string value) => Value = value;

    public string Value { get; }

    /// <summary>Null when she typed nothing: stars alone are a review too.</summary>
    public static Result<ReviewComment?> Create(string? typed)
    {
        var text = PlainText.Create("comment", typed, MaxLength);
        if (text.IsFailure)
        {
            return text.Error;
        }

        if (text.Value is null)
        {
            return Result.Success<ReviewComment?>(null);
        }

        return Link().IsMatch(text.Value)
            ? ReviewErrors.CommentHasLink
            : new ReviewComment(ManyEmptyLines().Replace(text.Value, "\n\n"));
    }

    public override string ToString() => "comment";

    /// <summary>https://…, www.…, an email address, or a Latin word with a known ending. Arabic letters may touch it.</summary>
    [GeneratedRegex(
        @"https?://|(?<![a-z0-9])www\.|[^\s@]@[^\s@.]+\.[^\s@]|[a-z][0-9-]*\.(?:" + Endings + @")(?![a-z0-9])",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Link();

    [GeneratedRegex(@"\n(?:[^\S\n]*\n){3,}")]
    private static partial Regex ManyEmptyLines();
}
