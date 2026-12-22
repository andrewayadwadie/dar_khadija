namespace DarKhadija.Domain.Search;

/// <summary>How well a product matches a text, best first (008 FR-003).</summary>
public enum SearchTier
{
    ExactName = 1,
    NamePrefix = 2,
    AllWordsInName = 3,
    Keyword = 4,
    Attribute = 5,
    Description = 6,
}

/// <summary>A product that has every typed word.</summary>
/// <param name="NameAr">Normalised, as is <paramref name="NameEn"/>.</param>
/// <param name="WordSources">For each typed word, the strongest place it was found in.</param>
public sealed record SearchCandidate(
    int ProductId, string NameAr, string NameEn, IReadOnlyCollection<SearchTermSource> WordSources,
    bool IsBestSeller, DateTime? PublishedAt);

public sealed record SearchHit(int ProductId, SearchTier Tier);

/// <summary>Puts matches in the order of specs/008-search-filters-sort/plan.md, Query algorithm step 4.</summary>
public static class SearchRank
{
    /// <param name="text">The whole typed text, normalised.</param>
    public static IReadOnlyList<SearchHit> Order(string text, IEnumerable<SearchCandidate> candidates) =>
    [
        .. candidates.Select(candidate => (Candidate: candidate, Tier: TierOf(text, candidate)))
            .OrderBy(match => match.Tier)
            .ThenByDescending(match => match.Candidate.IsBestSeller)
            .ThenByDescending(match => match.Candidate.PublishedAt)
            .ThenBy(match => match.Candidate.ProductId)
            .Select(match => new SearchHit(match.Candidate.ProductId, match.Tier)),
    ];

    public static SearchTier TierOf(string text, SearchCandidate candidate)
    {
        ArgumentException.ThrowIfNullOrEmpty(text);
        ArgumentNullException.ThrowIfNull(candidate);
        if (candidate.NameAr == text || candidate.NameEn == text)
        {
            return SearchTier.ExactName;
        }

        if (candidate.NameAr.StartsWith(text, StringComparison.Ordinal) || candidate.NameEn.StartsWith(text, StringComparison.Ordinal))
        {
            return SearchTier.NamePrefix;
        }

        return candidate.WordSources.Max() switch
        {
            SearchTermSource.Name => SearchTier.AllWordsInName,
            SearchTermSource.Keyword => SearchTier.Keyword,
            SearchTermSource.Attribute => SearchTier.Attribute,
            _ => SearchTier.Description,
        };
    }
}
