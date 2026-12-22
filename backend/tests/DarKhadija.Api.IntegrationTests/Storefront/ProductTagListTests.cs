using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

/// <summary>T040: a tag lists the products that have exactly it (008 FR-011).</summary>
public sealed class ProductTagListTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private FilterShop _shop = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _shop = await FilterShop.StartAsync(_api);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_tag_lists_only_the_products_that_have_exactly_it()
    {
        var tagged = await TaggedAsync("Satin gown", "evening");
        var both = await TaggedAsync("Velvet gown", "evening", "evening-dresses");
        await TaggedAsync("Similar tag", "evening-dresses");
        await _shop.AddAsync("Name evening in its title");
        var hidden = await TaggedAsync("Archived", "evening");
        await _shop.ArchiveAsync(hidden);

        Assert.Equal([tagged, both], await _shop.IdsAsync("tag=evening"));
        Assert.Equal([both], await _shop.IdsAsync("tag=evening&q=velvet"));
    }

    [Fact]
    public async Task The_answer_names_the_tag_in_the_asked_language()
    {
        await TaggedAsync("Satin gown", "evening");

        Assert.Equal("اسم evening", await TagNameAsync("tag=evening&lang=ar"));
        Assert.Equal("Name evening", await TagNameAsync("tag=evening&lang=en"));
        Assert.Null(await TagNameAsync("lang=en"));
    }

    [Fact]
    public async Task An_unknown_or_inactive_tag_lists_nothing_and_a_text_that_is_no_slug_is_refused()
    {
        await TaggedAsync("Satin gown", "evening");
        Assert.Single(await _shop.IdsAsync("tag=evening"));
        await _shop.DeactivateAsync("tags", "evening");

        foreach (var tag in new[] { "evening", "nobody-made-this" })
        {
            var page = await _api.ReadPublicAsync($"/products?tag={tag}");
            Assert.Equal(0, page.GetProperty("total").GetInt32());
            Assert.Empty(page.GetProperty("items").EnumerateArray());
            Assert.Equal(JsonValueKind.Null, page.GetProperty("tagName").ValueKind);
            Assert.Equal(0, (await _shop.FacetsAsync($"tag={tag}")).GetProperty("total").GetInt32());
        }

        Assert.Equal(
            (HttpStatusCode.BadRequest, "VALIDATION_FAILED"), await _api.ReadPublicFailureAsync("/products?tag=Evening%20Dresses"));
    }

    [Fact]
    public async Task A_tag_combines_with_the_filters_and_their_counts()
    {
        var coal = await _shop.AddAsync("Coal gown", await WithTagsAsync("evening"), new Choice("coal", "M"));
        await _shop.AddAsync("Ruby gown", await WithTagsAsync("evening"), new Choice("ruby", "M"));
        await _shop.AddAsync("Untagged", null, new Choice("coal", "M"));

        Assert.Equal([coal], await _shop.IdsAsync("tag=evening&colors=coal"));
        var facets = await _shop.FacetsAsync("tag=evening");
        Assert.Equal(2, facets.GetProperty("total").GetInt32());
        Assert.All(facets.GetProperty("colors").EnumerateArray(), color => Assert.Equal(1, color.GetProperty("count").GetInt32()));
    }

    [Fact]
    public async Task A_text_also_finds_the_words_of_tags_and_hidden_keywords()
    {
        await _shop.LookupAsync("tags", "soiree");
        var tagged = await TaggedAsync("Satin gown", "soiree");
        var keyword = await _shop.AddAsync("Velvet gown", body => body with { SearchKeywordsEn = "galabeya" });

        Assert.Equal([tagged], await _shop.IdsAsync("q=soiree"));
        Assert.Equal([keyword], await _shop.IdsAsync("q=galabeya"));
        Assert.DoesNotContain("galabeya", (await _api.ReadPublicAsync("/products?q=velvet")).GetRawText(), StringComparison.Ordinal);
    }

    private async Task<int> TaggedAsync(string name, params string[] tags) => await _shop.AddAsync(name, await WithTagsAsync(tags));

    private async Task<Func<ProductBody, ProductBody>> WithTagsAsync(params string[] tags)
    {
        var ids = new List<int>();
        foreach (var tag in tags)
        {
            ids.Add(await _shop.LookupAsync("tags", tag));
        }

        return body => body with { TagIds = ids };
    }

    private async Task<string?> TagNameAsync(string query) =>
        (await _api.ReadPublicAsync($"/products?{query}")).GetProperty("tagName").GetString();
}
