using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Catalog.Services;

/// <summary>What a product is found by: its own words and the names of what it is linked to, in both languages.</summary>
public sealed record SearchSource(
    string? NameAr, string? NameEn, string? KeywordsAr, string? KeywordsEn,
    LocalizedText? Category, LocalizedText? Material,
    IReadOnlyCollection<LocalizedText> Tags, IReadOnlyCollection<LocalizedText> Colors);

/// <summary>
/// Builds Product.SearchText (specs/008-search-filters-sort/plan.md, Normalisation): every field normalised,
/// each word once, and Arabic words starting with ال also without it, so الفستان is found by فستان.
/// </summary>
public static class SearchTextBuilder
{
    public const int MaxLength = 4000;

    private const string Article = "ال";

    public static string Build(SearchSource source)
    {
        ArgumentNullException.ThrowIfNull(source);

        IEnumerable<string?> texts =
        [
            source.NameAr, source.NameEn, source.KeywordsAr, source.KeywordsEn,
            source.Category?.Ar, source.Category?.En, source.Material?.Ar, source.Material?.En,
            .. source.Tags.SelectMany(tag => new[] { tag.Ar, tag.En }),
            .. source.Colors.SelectMany(color => new[] { color.Ar, color.En }),
        ];

        var words = new List<string>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var word in texts.SelectMany(ArabicTextNormalizer.Words))
        {
            Add(word);
            if (word.Length > Article.Length + 1 && word.StartsWith(Article, StringComparison.Ordinal))
            {
                Add(word[Article.Length..]);
            }
        }

        var text = string.Join(' ', words);
        return text.Length <= MaxLength ? text : text[..text.LastIndexOf(' ', MaxLength)];

        void Add(string word)
        {
            if (seen.Add(word))
            {
                words.Add(word);
            }
        }
    }
}
