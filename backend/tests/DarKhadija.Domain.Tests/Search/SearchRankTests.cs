using DarKhadija.Domain.Search;

namespace DarKhadija.Domain.Tests.Search;

/// <summary>T004: FR-003 and the ties inside a tier (plan.md, Query algorithm step 4).</summary>
public class SearchRankTests
{
    private const string Text = "evening dress";

    private static readonly DateTime Day = new(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc);

    [Theory]
    [InlineData("evening dress", SearchTier.ExactName)]
    [InlineData("evening dresses in silk", SearchTier.NamePrefix)]
    [InlineData("black evening dress", SearchTier.AllWordsInName)]
    public void The_name_decides_when_it_has_every_word(string name, SearchTier expected)
    {
        Assert.Equal(expected, TierOf(name, "", SearchTermSource.Name, SearchTermSource.Name));
        Assert.Equal(expected, TierOf("", name, SearchTermSource.Name, SearchTermSource.Name)); // Either language.
    }

    [Theory]
    [InlineData(SearchTermSource.Name, SearchTermSource.Keyword, SearchTier.Keyword)]
    [InlineData(SearchTermSource.Attribute, SearchTermSource.Keyword, SearchTier.Attribute)]
    [InlineData(SearchTermSource.Name, SearchTermSource.Description, SearchTier.Description)]
    [InlineData(SearchTermSource.Keyword, SearchTermSource.Keyword, SearchTier.Keyword)]
    public void Otherwise_the_weakest_word_decides(SearchTermSource first, SearchTermSource second, SearchTier expected) =>
        Assert.Equal(expected, TierOf("dress", "فستان", first, second));

    [Fact]
    public void Tiers_come_in_the_order_of_the_spec()
    {
        var hits = SearchRank.Order(Text,
        [
            Candidate(1, "dress", SearchTermSource.Description),
            Candidate(2, "dress", SearchTermSource.Attribute),
            Candidate(3, "dress", SearchTermSource.Keyword),
            Candidate(4, "black evening dress"),
            Candidate(5, "evening dress in black"),
            Candidate(6, "evening dress"),
        ]);

        Assert.Equal([6, 5, 4, 3, 2, 1], hits.Select(hit => hit.ProductId));
        Assert.Equal(Enum.GetValues<SearchTier>(), hits.Select(hit => hit.Tier));
    }

    [Fact]
    public void Inside_a_tier_best_sellers_then_the_newest_then_the_id()
    {
        var hits = SearchRank.Order(Text,
        [
            Candidate(1, "evening dress") with { PublishedAt = Day },
            Candidate(4, "evening dress") with { PublishedAt = Day.AddDays(1) },
            Candidate(3, "evening dress") with { PublishedAt = Day.AddDays(1) },
            Candidate(5, "evening dress") with { PublishedAt = Day.AddDays(-9), IsBestSeller = true },
            Candidate(2, "evening dress"),
        ]);

        Assert.Equal([5, 3, 4, 1, 2], hits.Select(hit => hit.ProductId));
    }

    [Fact]
    public void A_best_seller_never_passes_a_better_match()
    {
        var hits = SearchRank.Order(Text,
            [Candidate(1, "dress", SearchTermSource.Keyword) with { IsBestSeller = true }, Candidate(2, "black evening dress")]);

        Assert.Equal([2, 1], hits.Select(hit => hit.ProductId));
    }

    private static SearchTier TierOf(string nameAr, string nameEn, params SearchTermSource[] sources) =>
        SearchRank.TierOf(Text, new SearchCandidate(1, nameAr, nameEn, sources, false, null));

    private static SearchCandidate Candidate(int id, string name, SearchTermSource weakest = SearchTermSource.Name) =>
        new(id, "", name, [SearchTermSource.Name, weakest], false, null);
}
