using DarKhadija.Domain.Search;

namespace DarKhadija.Domain.Tests.Search;

/// <summary>T044: words that mean the same (008 FR-013).</summary>
public class SynonymGroupTests
{
    [Fact]
    public void Words_keep_their_spelling_and_are_compared_like_searches()
    {
        var group = SynonymGroup.Create([" عباية ", "Abaya", "الجلابية"]).Value;

        Assert.Equal(["عباية", "Abaya", "الجلابية"], group.Words.Select(word => word.Word));
        Assert.Equal(["عبايه", "abaya", "جلابيه"], group.Words.Select(word => word.NormalizedWord));
    }

    [Theory]
    [InlineData("عباية")] // One is not a group.
    [InlineData("عباية", "عبايه")] // The same word twice.
    [InlineData("عباية", "العباية")]
    [InlineData("abaya", "ABAYA")]
    [InlineData("عباية", "")]
    [InlineData("عباية", null)]
    [InlineData("عباية", "فستان سهرة")] // Two words.
    [InlineData("عباية", "a")]
    [InlineData("عباية", "!")]
    public void Anything_but_different_single_words_is_refused(params string?[] words) =>
        Assert.Equal("VALIDATION_FAILED", SynonymGroup.Create(words).Error.Code);

    [Fact]
    public void Two_to_ten_words_make_a_group()
    {
        static string[] Words(int count) => [.. Enumerable.Range(0, count).Select(index => $"word{index}")];

        Assert.True(SynonymGroup.Create(null).IsFailure);
        Assert.True(SynonymGroup.Create(Words(2)).IsSuccess);
        Assert.True(SynonymGroup.Create(Words(10)).IsSuccess);
        Assert.True(SynonymGroup.Create(Words(11)).IsFailure);
        Assert.True(SynonymGroup.Create(["abaya", new string('a', 51)]).IsFailure);
    }

    [Fact]
    public void A_change_keeps_the_words_that_stay_and_a_refused_one_changes_nothing()
    {
        var group = SynonymGroup.Create(["عبايه", "abaya"]).Value;
        var kept = group.Words[0];

        Assert.True(group.Change(["cloak", "عباية"]).IsSuccess);
        Assert.Equal(["عباية", "cloak"], group.Words.Select(word => word.Word));
        Assert.Same(kept, group.Words[0]);

        Assert.True(group.Change(["cloak"]).IsFailure);
        Assert.Equal(2, group.Words.Count);
    }
}
