namespace DarKhadija.Domain.Search;

/// <summary>
/// The words of a text as they are stored and as they are looked for. Both sides must go through here, or a
/// word could be stored in a form nobody can type.
/// </summary>
public static class SearchWords
{
    private const string Article = "ال";

    /// <summary>Normalised and cut to the length that is stored; a symbol alone is not a word.</summary>
    public static IEnumerable<string> Of(string? text) => ArabicTextNormalizer.Words(text)
        .Where(word => word.Any(char.IsLetterOrDigit))
        .Select(word => word.Length <= ProductSearchTerm.MaxLength ? word : word[..ProductSearchTerm.MaxLength]);

    /// <summary>The same words as one text, for comparing whole names.</summary>
    public static string Joined(string? text) => string.Join(' ', Of(text));

    /// <summary>The word, and without its article when it has one, so الفستان and فستان find each other.</summary>
    public static IReadOnlyList<string> Forms(string word)
    {
        ArgumentNullException.ThrowIfNull(word);
        return word.Length > Article.Length + 1 && word.StartsWith(Article, StringComparison.Ordinal)
            ? [word, word[Article.Length..]]
            : [word];
    }
}
