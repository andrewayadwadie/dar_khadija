using DarKhadija.Domain.Promotions;

namespace DarKhadija.Domain.Tests.Promotions;

/// <summary>T002: what counts as the same code, and codes the shop makes itself (012, FR-002).</summary>
public sealed class CouponCodeTests
{
    [Theory]
    [InlineData("eid20", "EID20")]
    [InlineData("  EID 20\r\n", "EID20")]
    [InlineData("\u200FEID20\u200E", "EID20")]
    [InlineData("\u2067EID\u00A020\u2069\uFEFF", "EID20")]
    [InlineData("EID٢٠", "EID20")]
    [InlineData("EID۲۰", "EID20")]
    [InlineData("DK–7KQ4M2", "DK-7KQ4M2")]
    [InlineData("DK—7KQ4M2", "DK-7KQ4M2")]
    [InlineData("DK\u20117KQ4M2", "DK-7KQ4M2")]
    [InlineData("DK\u22127KQ4M2", "DK-7KQ4M2")]
    [InlineData("عيد20", "عيد20")]
    [InlineData(null, "")]
    [InlineData(" \u200F ", "")]
    public void Typed_text_is_cleaned(string? typed, string code) => Assert.Equal(code, CouponCode.Clean(typed));

    [Theory]
    [InlineData("EID", true)]
    [InlineData("EID-20", true)]
    [InlineData("123456789012345678901234567890", true)]
    [InlineData("1234567890123456789012345678901", false)]
    [InlineData("EI", false)]
    [InlineData("", false)]
    [InlineData("eid", false)]
    [InlineData("EID_20", false)]
    [InlineData("عيد20", false)]
    [InlineData("EID٢٠", false)]
    [InlineData("EID\n", false)]
    public void A_code_has_3_to_30_capitals_digits_and_hyphens(string code, bool isValid) =>
        Assert.Equal(isValid, CouponCode.IsValid(code));

    [Fact]
    public void Codes_that_are_drawn_are_different_and_easy_to_read()
    {
        var codes = CouponCode.Draw("RMD", CouponCode.MaxPerBatch);

        Assert.Equal(CouponCode.MaxPerBatch, codes.Distinct(StringComparer.Ordinal).Count());
        Assert.All(codes, code =>
        {
            Assert.Matches(@"\ARMD-[A-Z2-9]{6}\z", code);
            Assert.DoesNotContain(code[4..], character => "01OIL".Contains(character));
            Assert.True(CouponCode.IsValid(code));
        });
    }
}
