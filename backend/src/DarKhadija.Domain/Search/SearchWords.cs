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

    /// <summary>
    /// A normalised text with each word spelled as in the first of these names that has it, in lower case. A word
    /// that no name has stays as it is.
    /// </summary>
    public static string AsWritten(string normalized, IEnumerable<string?> names)
    {
        ArgumentNullException.ThrowIfNull(normalized);
        ArgumentNullException.ThrowIfNull(names);
        var spellings = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var written in names.SelectMany(name => (name ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)))
        {
            if (Of(written).ToList() is [var word])
            {
                spellings.TryAdd(word, Trimmed(written).ToLowerInvariant());
            }
        }

        return string.Join(' ', normalized.Split(' ').Select(word => spellings.GetValueOrDefault(word, word)));
    }

    /// <summary>Without the brackets, commas and other marks around a word.</summary>
    private static string Trimmed(string written)
    {
        var from = 0;
        var to = written.Length;
        while (from < to && !char.IsLetterOrDigit(written[from]))
        {
            from++;
        }

        while (to > from && !char.IsLetterOrDigit(written[to - 1]))
        {
            to--;
        }

        return written[from..to];
    }
}
