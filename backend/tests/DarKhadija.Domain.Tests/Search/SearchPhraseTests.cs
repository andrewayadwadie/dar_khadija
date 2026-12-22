using DarKhadija.Domain.Search;

namespace DarKhadija.Domain.Tests.Search;

/// <summary>T003: what a shopper typed, as words to look for (plan.md, Query algorithm steps 1 and 2).</summary>
public class SearchPhraseTests
{
    /// <summary>Ways the same thing is typed: hamza, taa marbuta, alef maqsura, tashkeel, tatweel, digits, spacing.</summary>
    public static TheoryData<string, string> Variants => new()
    {
        { "فستان سهره", "فستان سهرة" },
        { "عبايه", "عباية" },
        { "عباءه", "عباءة" },
        { "بلوزه", "بلوزة" },
        { "تنوره", "تنورة" },
        { "جيبه", "جيبة" },
        { "طرحه", "طرحة" },
        { "بدله", "بدلة" },
        { "بيجامه", "بيجامة" },
        { "شنطه", "شنطة" },
        { "احمر", "أحمر" },
        { "اسود", "أسود" },
        { "ابيض", "أبيض" },
        { "ازرق", "أزرق" },
        { "اخضر", "أخضر" },
        { "اطلاله", "إطلالة" },
        { "اسدال", "إسدال" },
        { "اكسسوارات", "إكسسوارات" },
        { "انيق", "أنيق" },
        { "امنه", "آمنة" },
        { "الوان", "ألوان" },
        { "كاجوال انيقه", "كاجوال أنيقة" },
        { "مصلي", "مصلى" },
        { "حلي", "حلى" },
        { "ليلي", "ليلى" },
        { "فُسْتَان", "فستان" },
        { "قُفطان", "قفطان" },
        { "حَرير", "حرير" },
        { "فســتان", "فستان" },
        { "عبــــاية", "عباية" },
        { "مقاس ٣٨", "مقاس 38" },
        { "مقاس ۴۲", "مقاس 42" },
        { "فستان،سهرة", "فستان سهرة" },
        { "  فستان   سهرة  ", "فستان سهرة" },
        { "لؤلؤي", "لولوي" },
    };

    [Theory]
    [MemberData(nameof(Variants))]
    public void Ways_of_typing_the_same_Arabic_give_the_same_words(string typed, string written) =>
        Assert.Equal(SearchPhrase.Parse(written)!.Text, SearchPhrase.Parse(typed)!.Text);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("!؟ ،  ...")]
    [InlineData("-")]
    [InlineData("- --")]
    [InlineData("ف")]
    [InlineData(" a! ")]
    public void Spaces_symbols_or_one_letter_are_no_text(string? typed) => Assert.Null(SearchPhrase.Parse(typed));

    [Fact]
    public void Two_letters_are_enough() => Assert.Equal("فس", SearchPhrase.Parse("فس")!.Text);

    [Fact]
    public void Long_text_is_trimmed()
    {
        var phrase = SearchPhrase.Parse($"  {new string('a', 40)} {new string('b', 40)} {new string('c', 40)}")!;

        Assert.Equal(SearchPhrase.MaxLength, phrase.Text.Length);
        Assert.Equal(new string('c', 18), phrase.Words[2].Text);
    }

    [Fact]
    public void Only_the_first_six_different_words_count()
    {
        var phrase = SearchPhrase.Parse("one two two three four five six seven")!;

        Assert.Equal(["one", "two", "three", "four", "five", "six"], phrase.Words.Select(word => word.Text));
    }

    [Fact]
    public void Arabic_and_English_are_both_kept()
    {
        var phrase = SearchPhrase.Parse("فستان Black سهرة")!;

        Assert.Equal(["فستان", "black", "سهره"], phrase.Words.Select(word => word.Text));
    }

    [Fact]
    public void A_word_with_the_article_is_also_tried_without_it()
    {
        var phrase = SearchPhrase.Parse("الفستان black الي")!;

        Assert.Equal(["الفستان", "فستان"], phrase.Words[0].Forms);
        Assert.Equal(["black"], phrase.Words[1].Forms);
        Assert.Equal(["الي"], phrase.Words[2].Forms); // Too short to lose two letters.
    }

    [Fact]
    public void Corrected_words_take_the_place_of_the_typed_ones()
    {
        var phrase = SearchPhrase.Parse("فستام black سهرة")!;

        var corrected = phrase.Replace(new Dictionary<string, string> { ["فستام"] = "فستان" });

        Assert.Equal("فستان black سهره", corrected.Text);
        Assert.Equal(["فستان", "black", "سهره"], corrected.Words.Select(word => word.Text));
    }
}
