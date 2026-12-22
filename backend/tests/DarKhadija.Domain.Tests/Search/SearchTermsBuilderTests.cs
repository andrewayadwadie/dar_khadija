using DarKhadija.Domain.Catalog.Services;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Search;

/// <summary>T002: the words a product is found by, and where each came from (plan.md, Data).</summary>
public class SearchTermsBuilderTests
{
    private static readonly SearchSource Nothing = new(null, null, null, null, null, null, [], []);

    [Fact]
    public void Each_word_knows_where_it_came_from_in_both_languages()
    {
        var terms = SearchTermsBuilder.Build(new SearchSource(
            "فستان سهرة", "Evening dress", "سواريه", "soiree",
            Text("فساتين", "Dresses"), Text("شيفون", "Chiffon"),
            [Text("رمضان", "Ramadan")], [Text("أسود", "Black")],
            "<p>قماش ناعم</p>", "<p>Soft fabric</p>")).Terms;

        AssertSource(terms, SearchTermSource.Name, "فستان", "سهره", "evening", "dress");
        AssertSource(terms, SearchTermSource.Keyword, "سواريه", "soiree", "رمضان", "ramadan");
        AssertSource(terms, SearchTermSource.Attribute, "فساتين", "dresses", "شيفون", "chiffon", "اسود", "black");
        AssertSource(terms, SearchTermSource.Description, "قماش", "ناعم", "soft", "fabric");
        Assert.Equal(18, terms.Count);
    }

    [Fact]
    public void A_word_found_in_several_places_keeps_the_strongest()
    {
        var terms = SearchTermsBuilder.Build(Nothing with
        {
            NameEn = "Silk dress",
            KeywordsEn = "silk satin",
            Material = Text("ساتان", "Satin"),
            DescriptionHtmlEn = "<p>Silk satin, lined</p>",
        }).Terms;

        Assert.Equal(SearchTermSource.Name, terms["silk"]);
        Assert.Equal(SearchTermSource.Keyword, terms["satin"]);
        Assert.Equal(SearchTermSource.Attribute, terms["ساتان"]);
        Assert.Equal(SearchTermSource.Description, terms["lined"]);
    }

    [Fact]
    public void Markup_and_entities_of_a_description_are_not_words()
    {
        var terms = SearchTermsBuilder.Build(Nothing with
        {
            DescriptionHtmlEn = "<h2 class=\"title\">Soft</h2><p>cotton&nbsp;&amp; <a href=\"https://example.com/page\">linen</a></p><ul><li>one</li><li>two</li></ul>",
        }).Terms;

        Assert.Equal(["cotton", "linen", "one", "soft", "two"], terms.Keys.Order(StringComparer.Ordinal));
    }

    [Fact]
    public void A_word_with_the_article_is_also_stored_without_it()
    {
        var terms = SearchTermsBuilder.Build(Nothing with { NameAr = "الفستان", DescriptionHtmlAr = "<p>القماش</p>" }).Terms;

        AssertSource(terms, SearchTermSource.Name, "الفستان", "فستان");
        AssertSource(terms, SearchTermSource.Description, "القماش", "قماش");
    }

    [Fact]
    public void A_long_word_is_cut_and_symbols_alone_are_not_words()
    {
        var terms = SearchTermsBuilder.Build(Nothing with { NameEn = $"{new string('a', 60)} - dress" }).Terms;

        Assert.Equal([new string('a', ProductSearchTerm.MaxLength), "dress"], terms.Keys.Order(StringComparer.Ordinal));
    }

    [Fact]
    public void The_whole_names_are_kept_normalised()
    {
        var words = SearchTermsBuilder.Build(Nothing with { NameAr = "فُستان  السهرة!", NameEn = "The Evening - Dress" });

        Assert.Equal("فستان السهره", words.NameAr);
        Assert.Equal("the evening dress", words.NameEn);
        Assert.Equal(("", ""), (SearchTermsBuilder.Build(Nothing).NameAr, SearchTermsBuilder.Build(Nothing).NameEn));
    }

    private static void AssertSource(IReadOnlyDictionary<string, SearchTermSource> terms, SearchTermSource source, params string[] words) =>
        Assert.All(words, word => Assert.Equal(source, terms.GetValueOrDefault(word)));

    private static LocalizedText Text(string ar, string en) => LocalizedText.Create(ar, en, 80).Value;
}
