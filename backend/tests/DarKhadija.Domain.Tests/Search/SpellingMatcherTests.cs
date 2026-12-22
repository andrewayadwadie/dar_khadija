using DarKhadija.Domain.Search;

namespace DarKhadija.Domain.Tests.Search;

/// <summary>T005: the closest word the shop uses (plan.md, Query algorithm step 5).</summary>
public class SpellingMatcherTests
{
    [Theory]
    [InlineData("فستام", "فستان")]
    [InlineData("فتسان", "فستان")] // Swapped neighbours are one mistake.
    [InlineData("فستاان", "فستان")]
    [InlineData("فسان", "فستان")]
    [InlineData("الفستام", "فستان")] // Tried without the article too.
    [InlineData("kaftna", "kaftan")]
    [InlineData("evning", "evening")]
    [InlineData("evenign", "evening")]
    [InlineData("chifonn", "chiffon")]
    public void A_small_mistake_finds_the_word(string typed, string expected) =>
        Assert.Equal(expected, Closest(typed, "فستان", "kaftan", "evening", "chiffon"));

    [Theory]
    [InlineData("abc", "abd", true)]
    [InlineData("abcde", "abcxe", true)]
    [InlineData("abcde", "abxxe", false)] // Up to five letters: one mistake.
    [InlineData("abcdef", "abxxef", true)]
    [InlineData("abcdef", "axxxef", false)] // From six: two.
    [InlineData("ab", "ac", false)] // Under three: never corrected.
    public void How_far_it_may_be_depends_on_the_length(string typed, string word, bool found) =>
        Assert.Equal(found ? word : null, Closest(typed, word));

    [Fact]
    public void The_closest_word_wins_even_when_another_is_more_common() =>
        Assert.Equal("chiffon", SpellingMatcher.Closest(new SearchWord("chifon"), [new("chignon", 90), new("chiffon", 1)]));

    [Fact]
    public void The_more_common_word_wins_a_tie()
    {
        Assert.Equal("silk", SpellingMatcher.Closest(new SearchWord("sipk"), [new("sick", 1), new("silk", 8)]));
        Assert.Equal("sick", SpellingMatcher.Closest(new SearchWord("sipk"), [new("silk", 3), new("sick", 3)])); // The same answer every time.
    }

    [Fact]
    public void Nothing_close_gives_nothing() => Assert.Null(Closest("zzzzzz", "فستان", "evening"));

    private static string? Closest(string typed, params string[] words) =>
        SpellingMatcher.Closest(new SearchWord(typed), [.. words.Select(word => new ShopWord(word, 1))]);
}
