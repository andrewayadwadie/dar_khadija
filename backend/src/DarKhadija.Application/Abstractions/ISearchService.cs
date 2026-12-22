using System.ComponentModel;
using DarKhadija.Domain.Search;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Finds products by text. How it does so stays behind this interface, so that a search engine can replace it
/// later without changing the API (specs/008-search-filters-sort/spec.md, Assumptions).
/// </summary>
public interface ISearchService
{
    /// <summary>Every product shoppers may see that matches, best first. Sold-out ones are not moved.</summary>
    Task<SearchMatches> FindAsync(SearchPhrase phrase, CancellationToken cancellationToken);

    /// <summary>
    /// The categories shoppers may see whose name, in either language, has every word by the same rules, in no
    /// order. Not corrected and not cached.
    /// </summary>
    Task<IReadOnlyList<int>> FindCategoriesAsync(SearchPhrase phrase, CancellationToken cancellationToken);
}

/// <summary>What one text finds. Never changed after it is made, so the cache may hand out the same copy.</summary>
/// <param name="Hits">The direct matches, then those of the corrected text.</param>
/// <param name="DirectCount">How many of them match what she typed.</param>
/// <param name="CorrectedText">The corrected text, as the shop writes it, when it added matches.</param>
[ImmutableObject(true)]
public sealed record SearchMatches(IReadOnlyList<SearchHit> Hits, int DirectCount, string? CorrectedText);
