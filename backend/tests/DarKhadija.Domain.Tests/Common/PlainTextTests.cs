using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Tests.Common;

/// <summary>T003: text of several lines that a shopper or the staff typed (011, 013).</summary>
public sealed class PlainTextTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \r\n\t ")]
    public void Nothing_typed_is_no_text(string? typed)
    {
        var text = PlainText.Create("note", typed, 10);

        Assert.True(text.IsSuccess);
        Assert.Null(text.Value);
    }

    [Theory]
    [InlineData("  قماش ناعم  ", "قماش ناعم")]
    [InlineData("one\r\ntwo\rthree\nfour", "one\ntwo\nthree\nfour")]
    [InlineData("<b>nice</b> & soft", "<b>nice</b> & soft")]
    public void It_is_trimmed_and_every_line_ends_the_same_way(string typed, string kept) =>
        Assert.Equal(kept, PlainText.Create("note", typed, 100).Value);

    [Fact]
    public void Its_length_is_counted_after_trimming()
    {
        Assert.Equal(new string('a', 10), PlainText.Create("note", $"  {new string('a', 10)} ", 10).Value);

        var refused = PlainText.Create("note", new string('a', 11), 10);

        Assert.Equal("VALIDATION_FAILED", refused.Error.Code);
        Assert.Equal(ErrorType.Validation, refused.Error.Type);
        Assert.Equal(["note"], refused.Error.Fields!.Keys);
    }

    [Theory]
    [InlineData("a\0b")]
    [InlineData("a\tb")]
    [InlineData("a\u001Bb")]
    [InlineData("a\u007Fb")]
    public void Control_characters_are_refused(string typed) =>
        Assert.Equal("VALIDATION_FAILED", PlainText.Create("note", typed, 10).Error.Code);
}
