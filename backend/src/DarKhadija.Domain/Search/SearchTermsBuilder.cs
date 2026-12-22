using System.Net;
using System.Text.RegularExpressions;
using DarKhadija.Domain.Catalog.Services;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Search;

/// <summary>A product's whole names, normalised, and every word it is found by.</summary>
public sealed record ProductSearchWords(string NameAr, string NameEn, IReadOnlyDictionary<string, SearchTermSource> Terms);

/// <summary>Builds the rows of <see cref="ProductSearchTerm"/> (specs/008-search-filters-sort/plan.md, Data).</summary>
public static partial class SearchTermsBuilder
{
    public static ProductSearchWords Build(SearchSource source)
    {
        ArgumentNullException.ThrowIfNull(source);

        // Strongest first, so the first place a word is found in is the one to keep.
        var terms = new Dictionary<string, SearchTermSource>(StringComparer.Ordinal);
        Add(SearchTermSource.Name, source.NameAr, source.NameEn);
        Add(SearchTermSource.Keyword, [source.KeywordsAr, source.KeywordsEn, .. Both(source.Tags)]);
        Add(SearchTermSource.Attribute,
            [source.Category?.Ar, source.Category?.En, source.Material?.Ar, source.Material?.En, .. Both(source.Colors)]);
        Add(SearchTermSource.Description, WithoutMarkup(source.DescriptionHtmlAr), WithoutMarkup(source.DescriptionHtmlEn));

        return new ProductSearchWords(SearchWords.Joined(source.NameAr), SearchWords.Joined(source.NameEn), terms);

        void Add(SearchTermSource from, params IEnumerable<string?> texts)
        {
            foreach (var word in texts.SelectMany(SearchWords.Of).SelectMany(SearchWords.Forms))
            {
                terms.TryAdd(word, from);
            }
        }
    }

    private static IEnumerable<string?> Both(IEnumerable<LocalizedText> names) => names.SelectMany(name => new[] { name.Ar, name.En });

    /// <summary>Tags first, then entities, so a typed "&amp;lt;" never becomes a tag. A tag separates words.</summary>
    private static string WithoutMarkup(string? html) => WebUtility.HtmlDecode(Markup().Replace(html ?? "", " "));

    [GeneratedRegex("<[^>]*>")]
    private static partial Regex Markup();
}
