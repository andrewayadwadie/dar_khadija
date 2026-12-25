using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reviews;

namespace DarKhadija.Domain.Tests.Reviews;

/// <summary>T003: what a comment may say (013, FR-001).</summary>
public sealed class ReviewCommentTests
{
    private static string? Kept(string? typed) => ReviewComment.Create(typed).Value?.Value;

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  \r\n  ")]
    public void Without_words_there_is_no_comment(string? typed)
    {
        var comment = ReviewComment.Create(typed);

        Assert.True(comment.IsSuccess);
        Assert.Null(comment.Value);
    }

    [Fact]
    public void It_has_at_most_1000_characters()
    {
        Assert.Equal(1000, Kept($" {new string('ج', 1000)} ")!.Length);

        var refused = ReviewComment.Create(new string('ج', 1001));

        Assert.Equal("VALIDATION_FAILED", refused.Error.Code);
        Assert.Equal(["comment"], refused.Error.Fields!.Keys);
    }

    [Theory]
    [InlineData("جميل\r\nجداً", "جميل\nجداً")]
    [InlineData("one\n\ntwo", "one\n\ntwo")]
    [InlineData("one\n\n\ntwo", "one\n\n\ntwo")]
    [InlineData("one\n\n\n\ntwo", "one\n\ntwo")]
    [InlineData("one\r\n\r\n \r\n\r\n\r\ntwo\n\n\n\n\nthree", "one\n\ntwo\n\nthree")]
    public void More_than_two_empty_lines_become_one(string typed, string kept) => Assert.Equal(kept, Kept(typed));

    [Fact]
    public void Control_characters_are_refused() =>
        Assert.Equal("VALIDATION_FAILED", ReviewComment.Create("nice\u0007").Error.Code);

    [Theory]
    [InlineData("<b>nice</b> <script>alert(1)</script>")]
    [InlineData("5 > 4 & 3 < 4")]
    public void Html_is_kept_as_the_text_it_is(string typed) => Assert.Equal(typed, Kept(typed));

    [Theory]
    [InlineData("http://example.test/a")]
    [InlineData("see https://example.test")]
    [InlineData("HTTPS://EXAMPLE.TEST")]
    [InlineData("اشتريته من https://x.test وكان جميلاً")]
    [InlineData("www.example")]
    [InlineData("زوريWWW.example")]
    [InlineData("example.com")]
    [InlineData("EXAMPLE.COM")]
    [InlineData("زوروا example.com الآن")]
    [InlineData("زورواexample.comالآن")]
    [InlineData("shop24.net/offers")]
    [InlineData("my-shop.com.eg")]
    [InlineData("wa.me/201000000000")]
    [InlineData("bit.ly/abc")]
    [InlineData("t.me/shop")]
    [InlineData("dress.shop, dress.store")]
    [InlineData("mona@example.test")]
    [InlineData("راسليني mona.ahmed@mail.example.test شكراً")]
    [InlineData("MONA@EXAMPLE.ORG")]
    public void A_link_or_an_email_address_is_refused(string typed)
    {
        var refused = ReviewComment.Create(typed);

        Assert.Equal("REVIEW_COMMENT_HAS_LINK", refused.Error.Code);
        Assert.Equal(ErrorType.Validation, refused.Error.Type);
    }

    [Theory]
    [InlineData("nice.Thanks")]
    [InlineData("nice.Comfortable and soft")]
    [InlineData("very good.Even my mother likes it")]
    [InlineData("4.5")]
    [InlineData("size 4.5.")]
    [InlineData("جميل… شكراً")]
    [InlineData("nice... com")]
    [InlineData("ق.م")]
    [InlineData("جميل.شكراً")]
    [InlineData("Awww. Love it")]
    [InlineData("I paid 500 @ the shop")]
    [InlineData("com")]
    [InlineData("مقاس M.")]
    public void A_full_stop_makes_no_link(string typed) => Assert.Equal(typed, Kept(typed));

    [Fact]
    public void Long_text_without_a_link_is_judged_at_once()
    {
        // Text that keeps a careless pattern busy: almost a link, again and again.
        foreach (var piece in new[] { "a", "a0", "a-", "a@", "w", ".", "\n ", "a." })
        {
            var typed = "x" + string.Concat(Enumerable.Repeat(piece, 990 / piece.Length)) + "x";
            var watch = System.Diagnostics.Stopwatch.StartNew();

            ReviewComment.Create(typed);

            Assert.True(watch.Elapsed < TimeSpan.FromMilliseconds(500), $"'{piece}' took {watch.Elapsed}.");
        }
    }
}
