namespace DarKhadija.Domain.Catalog;

/// <summary>
/// Another visible product as "You may also like" ranks it against the product on the page. A class with init
/// properties, not a positional record, so a database query can build it and still order by its members.
/// </summary>
public sealed class SimilarCandidate
{
    public int Id { get; init; }

    /// <summary>At least one sellable variant has stock.</summary>
    public bool InStock { get; init; }

    /// <summary>How many of the page product's active tags this product also has.</summary>
    public int SharedTags { get; init; }

    public bool SameCategory { get; init; }

    public bool IsBestSeller { get; init; }

    public DateTime? PublishedAt { get; init; }
}

/// <summary>
/// The order of similar products (007 FR-007): a product must share the category or a tag. Those in stock come first;
/// then more shared tags, the same category, best sellers, the newest publication and finally the lower id.
/// It works on a query, so the database orders before the first <see cref="MaxShown"/> are taken.
/// </summary>
public static class SimilarProductsRanker
{
    public const int MaxShown = 12;

    public static IOrderedQueryable<SimilarCandidate> Rank(IQueryable<SimilarCandidate> candidates)
    {
        ArgumentNullException.ThrowIfNull(candidates);
        return candidates
            .Where(candidate => candidate.SameCategory || candidate.SharedTags > 0)
            .OrderByDescending(candidate => candidate.InStock)
            .ThenByDescending(candidate => candidate.SharedTags)
            .ThenByDescending(candidate => candidate.SameCategory)
            .ThenByDescending(candidate => candidate.IsBestSeller)
            .ThenByDescending(candidate => candidate.PublishedAt)
            .ThenBy(candidate => candidate.Id);
    }
}
