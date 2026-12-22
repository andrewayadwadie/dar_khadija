using DarKhadija.Domain.Search;

namespace DarKhadija.Domain.Tests.Search;

public sealed class SearchWordsTests
{
    [Theory]
    [InlineData("فستان سهره", "فستان سهرة (أسود)", "فستان سهرة")]
    [InlineData("اسود", "فستان سهرة (أسود)", "أسود")]
    [InlineData("chiffon", "White Chiffon, long", "chiffon")]
    [InlineData("سهر فستان", "فستان سهرة", "سهر فستان")] // Only the start of a word was typed.
    [InlineData("حرير", null, "حرير")]
    public void A_corrected_text_is_spelled_as_the_shop_writes_it(string normalized, string? name, string expected) =>
        Assert.Equal(expected, SearchWords.AsWritten(normalized, [name]));

    [Fact]
    public void The_first_name_that_has_the_word_decides() =>
        Assert.Equal("سهرة", SearchWords.AsWritten("سهره", ["حرير", "سهرة", "سهره"]));
}
