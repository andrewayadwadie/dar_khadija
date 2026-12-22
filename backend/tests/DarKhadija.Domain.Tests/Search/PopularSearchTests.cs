using DarKhadija.Domain.Search;

namespace DarKhadija.Domain.Tests.Search;

/// <summary>T044: a popular search has both languages and is something to look for (008 FR-012).</summary>
public class PopularSearchTests
{
    [Fact]
    public void It_keeps_both_texts_trimmed_and_its_place()
    {
        var popular = PopularSearch.Create(" فستان سهرة ", " Evening dress ", 2).Value;

        Assert.Equal(("فستان سهرة", "Evening dress", 2), (popular.Text.Ar, popular.Text.En, popular.DisplayOrder));
        popular.MoveTo(1);
        Assert.Equal(1, popular.DisplayOrder);
    }

    [Theory]
    [InlineData(null, "Dress")]
    [InlineData("فستان", " ")]
    [InlineData("ف", "Dress")]
    [InlineData("فستان", "!!")]
    public void Both_languages_are_required_and_must_find_something(string? ar, string? en) =>
        Assert.True(PopularSearch.Create(ar, en, 1).IsFailure);

    [Fact]
    public void Sixty_characters_is_the_most()
    {
        var longest = new string('a', PopularSearch.MaxLength);

        Assert.True(PopularSearch.Create(longest, longest, 1).IsSuccess);
        Assert.True(PopularSearch.Create(longest + "a", longest, 1).IsFailure);
        Assert.True(PopularSearch.Create(longest, longest + "a", 1).IsFailure);
    }
}
