using DarKhadija.Domain.Catalog.Services;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Catalog;

/// <summary>T023: the normaliser of specs/008-search-filters-sort/plan.md and the fields it combines.</summary>
public class SearchTextBuilderTests
{
    [Theory]
    [InlineData("أحمر", "احمر")]
    [InlineData("إطلالة", "اطلاله")]
    [InlineData("آمنة", "امنه")]
    [InlineData("ٱلسهرة", "السهره")]
    [InlineData("عباءة", "عباءه")]
    [InlineData("مستشفى", "مستشفي")]
    [InlineData("مؤقت", "موقت")]
    [InlineData("بيئة", "بييه")]
    [InlineData("فُسْتَانٌ", "فستان")]
    [InlineData("طـــويل", "طويل")]
    [InlineData("Evening DRESS", "evening dress")]
    [InlineData("مقاس ٣٨", "مقاس 38")]
    [InlineData("  فستان،   سهرة!  ", "فستان سهره")]
    [InlineData("t-shirt", "t-shirt")]
    [InlineData("ﻻ", "لا")] // A presentation form, unfolded by NFKC.
    [InlineData(null, "")]
    public void Each_way_of_typing_a_word_is_folded_into_one(string? text, string expected) =>
        Assert.Equal(expected, ArabicTextNormalizer.Normalize(text));

    [Fact]
    public void The_names_keywords_category_material_tags_and_colours_are_combined_once_each()
    {
        var text = SearchTextBuilder.Build(new SearchSource(
            "فستان سهرة", "Evening dress", "سواريه", "soiree",
            Text("فساتين", "Dresses"), Text("شيفون", "Chiffon"),
            [Text("رمضان", "Ramadan")], [Text("أسود", "Black"), Text("وردي", "Dress")]));

        Assert.Equal("فستان سهره evening dress سواريه soiree فساتين dresses شيفون chiffon رمضان ramadan اسود black وردي", text);
    }

    [Fact]
    public void A_word_with_the_article_is_also_found_without_it()
    {
        var text = SearchTextBuilder.Build(new SearchSource("الفستان الأسود", null, null, null, null, null, [], []));

        Assert.Equal("الفستان فستان الاسود اسود", text);
    }

    [Fact]
    public void Missing_fields_are_skipped_and_a_long_text_is_cut_at_a_word()
    {
        Assert.Equal("", SearchTextBuilder.Build(new SearchSource(null, null, null, null, null, null, [], [])));

        var many = string.Join(' ', Enumerable.Range(1, 2000).Select(number => $"w{number}"));
        var text = SearchTextBuilder.Build(new SearchSource(many, null, null, null, null, null, [], []));

        Assert.True(text.Length <= SearchTextBuilder.MaxLength);
        Assert.False(text.EndsWith(' '));
        Assert.StartsWith("w1 w2 ", text, StringComparison.Ordinal);
    }

    private static LocalizedText Text(string ar, string en) => LocalizedText.Create(ar, en, 80).Value;
}
