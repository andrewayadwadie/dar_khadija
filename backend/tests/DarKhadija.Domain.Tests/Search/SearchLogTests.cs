using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Search;

/// <summary>T044: what a search log keeps, and what it must never keep (008 FR-009).</summary>
public class SearchLogTests
{
    private static readonly DateTime Now = new(2026, 12, 22, 10, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void It_keeps_the_text_as_typed_and_as_compared()
    {
        var log = SearchLog.Create("  فستان سهرة ", 4, Language.Ar, Now)!;

        Assert.Equal("فستان سهرة", log.Query);
        Assert.Equal("فستان سهره", log.NormalizedQuery);
        Assert.Equal((4, Language.Ar, Now), (log.ResultCount, log.Locale, log.CreatedAt));
    }

    [Fact]
    public void Both_texts_are_cut_to_100_characters()
    {
        var log = SearchLog.Create(string.Concat(Enumerable.Repeat("ab ", 60)), 0, Language.En, Now)!;

        Assert.InRange(log.Query.Length, 98, 100);
        Assert.InRange(log.NormalizedQuery.Length, 98, 100);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData("!?")]
    [InlineData("ف")]
    public void Text_that_says_nothing_is_not_logged(string? typed) => Assert.Null(Create(typed));

    [Theory]
    [InlineData("01012345678")]
    [InlineData("٠١٠١٢٣٤٥٦٧٨")]
    [InlineData("۰۱۰۱۲۳۴۵۶۷۸")]
    [InlineData("0101 234 5678")]
    [InlineData("0101-234-5678")]
    [InlineData("0101–234–5678")]
    [InlineData("(02) 2345.6789")]
    [InlineData("+20 101 234 5678")]
    [InlineData("0020/101/2345678")]
    [InlineData("\u202A+20 101\u00A0234\u00A05678\u202C")]
    [InlineData("0101\u200F2345678")]
    [InlineData("فستان ٠١٠١ ٢٣٤ ٥٦٧٨ من فضلك")]
    [InlineData("dress01012345678")]
    [InlineData("23456789")] // A landline without its area code.
    public void A_text_with_a_phone_number_is_not_logged(string typed) => Assert.Null(Create(typed));

    [Fact]
    public void A_number_after_the_part_that_is_kept_still_stops_it() =>
        Assert.Null(Create(new string('a', 95) + " 01012345678"));

    [Theory]
    [InlineData("nada@example.com")]
    [InlineData("فستان nada.samy+shop@example.com")]
    [InlineData("nada @ example.com")]
    [InlineData("nada＠example.com")]
    public void A_text_with_an_email_address_is_not_logged(string typed) => Assert.Null(Create(typed));

    [Theory]
    [InlineData("فستان 2026")]
    [InlineData("مقاس 38 40 42")]
    [InlineData("عباية 1500")]
    [InlineData("@ abaya")]
    public void Sizes_years_and_prices_are_logged(string typed) => Assert.NotNull(Create(typed));

    private static SearchLog? Create(string? typed) => SearchLog.Create(typed, 0, Language.Ar, Now);
}
