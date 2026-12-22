using DarKhadija.Domain.Catalog;

namespace DarKhadija.Domain.Tests.Catalog;

/// <summary>T066: the order of "You may also like" (007 US6, FR-007).</summary>
public sealed class SimilarProductsRankerTests
{
    private static readonly DateTime Older = new(2026, 12, 1, 9, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Newer = Older.AddDays(3);

    private static SimilarCandidate Candidate(
        int id, bool inStock = true, int sharedTags = 0, bool sameCategory = true, bool bestSeller = false, DateTime? published = null) =>
        new()
        {
            Id = id, InStock = inStock, SharedTags = sharedTags, SameCategory = sameCategory,
            IsBestSeller = bestSeller, PublishedAt = published ?? Older,
        };

    private static int[] Rank(params SimilarCandidate[] candidates) =>
        [.. SimilarProductsRanker.Rank(candidates.AsQueryable()).Select(candidate => candidate.Id)];

    [Fact]
    public void A_product_in_stock_comes_before_a_sold_out_one_however_related_it_is() =>
        Assert.Equal([2, 1], Rank(
            Candidate(1, inStock: false, sharedTags: 5, bestSeller: true, published: Newer),
            Candidate(2, sameCategory: false, sharedTags: 1)));

    [Fact]
    public void More_shared_tags_rank_higher() =>
        Assert.Equal([3, 2, 1], Rank(Candidate(1), Candidate(2, sharedTags: 1), Candidate(3, sharedTags: 2)));

    [Fact]
    public void Shared_tags_count_before_the_same_category() =>
        Assert.Equal([2, 1], Rank(Candidate(1, sharedTags: 1), Candidate(2, sameCategory: false, sharedTags: 2)));

    [Fact]
    public void The_same_category_comes_before_a_best_seller() =>
        Assert.Equal([2, 1], Rank(Candidate(1, sameCategory: false, sharedTags: 1, bestSeller: true), Candidate(2, sharedTags: 1)));

    [Fact]
    public void A_best_seller_comes_before_a_newer_product() =>
        Assert.Equal([2, 1], Rank(Candidate(1, published: Newer), Candidate(2, bestSeller: true)));

    [Fact]
    public void A_newer_product_comes_first_among_equals() =>
        Assert.Equal([2, 1], Rank(Candidate(1), Candidate(2, published: Newer)));

    [Fact]
    public void The_lower_id_breaks_a_full_tie() =>
        Assert.Equal([4, 7, 9], Rank(Candidate(9), Candidate(4), Candidate(7)));

    [Fact]
    public void Sold_out_products_keep_the_same_order_among_themselves() =>
        Assert.Equal([5, 3, 2, 1], Rank(
            Candidate(1, inStock: false),
            Candidate(2, inStock: false, bestSeller: true),
            Candidate(3, inStock: false, sharedTags: 1),
            Candidate(5)));

    [Fact]
    public void Only_products_sharing_the_category_or_a_tag_are_candidates() =>
        Assert.Equal([2, 1], Rank(
            Candidate(1),
            Candidate(2, sameCategory: false, sharedTags: 1),
            Candidate(3, sameCategory: false, bestSeller: true)));
}
