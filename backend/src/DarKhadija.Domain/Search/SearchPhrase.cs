namespace DarKhadija.Domain.Search;

/// <summary>One typed word, normalised.</summary>
public sealed record SearchWord(string Text)
{
    /// <summary>The ways to look for it: as typed, and without the article.</summary>
    public IReadOnlyList<string> Forms => SearchWords.Forms(Text);
}

/// <summary>What a shopper typed, ready to look for (specs/008-search-filters-sort/plan.md, Query algorithm).</summary>
public sealed class SearchPhrase
{
    public const int MaxLength = 100;

    public const int MaxWords = 6;

    private const int MinLetters = 2;

    private SearchPhrase(IReadOnlyList<string> words)
    {
        Text = string.Join(' ', words);
        Words = [.. words.Distinct(StringComparer.Ordinal).Take(MaxWords).Select(word => new SearchWord(word))];
    }

    /// <summary>All of it, normalised, to compare with whole names.</summary>
    public string Text { get; }

    /// <summary>The words a product must have: the first <see cref="MaxWords"/> different ones.</summary>
    public IReadOnlyList<SearchWord> Words { get; }

    /// <summary>Null when there is nothing to look for: no letters or digits, or only one.</summary>
    public static SearchPhrase? Parse(string? typed)
    {
        var text = (typed ?? "").Trim();
        var words = SearchWords.Of(text.Length <= MaxLength ? text : text[..MaxLength]).ToList();
        return words.Sum(word => word.Length) < MinLetters ? null : new SearchPhrase(words);
    }

    /// <summary>The same phrase with some words corrected.</summary>
    public SearchPhrase Replace(IReadOnlyDictionary<string, string> corrections)
    {
        ArgumentNullException.ThrowIfNull(corrections);
        return new SearchPhrase([.. Text.Split(' ').Select(word => corrections.GetValueOrDefault(word, word))]);
    }
}
