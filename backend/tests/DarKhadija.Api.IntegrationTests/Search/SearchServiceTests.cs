using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Search;
using Microsoft.Extensions.DependencyInjection;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Search;

/// <summary>T007: matching, ranking and spelling behind ISearchService (008 FR-002, FR-003).</summary>
public sealed class SearchServiceTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner, "Occasion");
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Every_word_must_match_and_the_start_of_a_word_is_enough()
    {
        var both = await AddAsync("Black velvet gown", "فستان مخمل أسود");
        await AddAsync("Black linen shirt", "قميص كتان أسود");
        await AddAsync("Velvet scarf", "وشاح مخمل");

        Assert.Equal([both], await IdsAsync("velvet black"));
        Assert.Equal([both], await IdsAsync("vel bla"));
        Assert.Equal([both], await IdsAsync("فستان اسود"));
        Assert.Equal([both], await IdsAsync("الفستان velvet")); // Mixed languages, and an article the shop does not use.
        Assert.Equal(0, (await FindAsync("elvet")).DirectCount); // Only from the start; it is a spelling mistake at most.
    }

    [Fact]
    public async Task Better_matches_come_first()
    {
        var tag = Id((await _owner.PostAsync("/lookups/tags", new LookupBody("كتان", "Linen"))).Ok().Json);
        var described = await AddAsync("Summer top", "بلوزة", body => body with { DescriptionHtmlEn = "<p>Woven with linen</p>" });
        var tagged = await AddAsync("Summer set", "طقم", body => body with { TagIds = [tag] });
        var inName = await AddAsync("Summer linen", "صيفي");
        var prefix = await AddAsync("Linen trousers", "بنطلون");
        var exact = await AddAsync("Linen", "كتان خام");

        var found = await FindAsync("LINEN");

        Assert.Equal([exact, prefix, inName, tagged, described], found.Hits.Select(hit => hit.ProductId));
        Assert.Equal(
            [SearchTier.ExactName, SearchTier.NamePrefix, SearchTier.AllWordsInName, SearchTier.Keyword, SearchTier.Description],
            found.Hits.Select(hit => hit.Tier));
        Assert.Equal(5, found.DirectCount);
        Assert.Null(found.CorrectedText);
    }

    [Fact]
    public async Task Products_shoppers_cannot_see_are_never_found()
    {
        var hidden = Id((await _owner.PostAsync("/categories", new CategoryBody("مخفي", "Backroom"))).Ok().Json);
        var shown = await AddAsync("Satin robe", "روب");
        await AddAsync("Satin robe hidden", "روب", body => body with { CategoryId = hidden });
        await _catalog.CreateAsync(_catalog.Body("Satin robe draft"));
        var deleted = await AddAsync("Satin robe deleted", "روب");
        (await _owner.DeleteAsync($"/products/{deleted}")).Ok();
        (await _owner.PutAsync($"/categories/{hidden}", new CategoryBody("مخفي", "Backroom", IsActive: false))).Ok();

        Assert.Equal([shown], await IdsAsync("satin robe"));
    }

    [Fact]
    public async Task A_misspelled_word_finds_the_closest_word_of_the_shop()
    {
        var gown = await AddAsync("Evening gown", "فستان سهرة");

        var found = await FindAsync("فستام سهره");

        Assert.Equal([gown], found.Hits.Select(hit => hit.ProductId));
        Assert.Equal(0, found.DirectCount);
        Assert.Equal("فستان سهرة", found.CorrectedText); // As the shop writes it.

        var nothing = await FindAsync("zzzzzz");
        Assert.Empty(nothing.Hits);
        Assert.Null(nothing.CorrectedText);
    }

    [Fact]
    public async Task Corrected_matches_follow_the_direct_ones()
    {
        // The mistake is in one description, so it has a direct match, but it is not a word the shop uses.
        var direct = await AddAsync("Plain top", "بلوزة", body => body with { DescriptionHtmlEn = "<p>Soft chifon</p>" });
        var corrected = await AddAsync("Chiffon", "شيفون");

        var found = await FindAsync("chifon");

        Assert.Equal([direct, corrected], found.Hits.Select(hit => hit.ProductId));
        Assert.Equal(1, found.DirectCount);
        Assert.Equal("chiffon", found.CorrectedText);
    }

    [Fact]
    public async Task Enough_direct_matches_are_not_corrected()
    {
        for (var number = 1; number <= 3; number++)
        {
            await AddAsync($"Top {number}", "بلوزة", body => body with { DescriptionHtmlEn = "<p>Soft chifon</p>" });
        }

        await AddAsync("Chiffon", "شيفون");

        var found = await FindAsync("chifon");

        Assert.Equal(3, found.Hits.Count);
        Assert.Null(found.CorrectedText);
    }

    [Fact]
    public async Task A_correction_never_names_a_word_only_hidden_products_have()
    {
        await AddAsync("Evening gown", "فستان سهرة");
        await _catalog.CreateAsync(_catalog.Body("Organza secret")); // A draft.

        var found = await FindAsync("organzo");

        Assert.Empty(found.Hits);
        Assert.Null(found.CorrectedText);
    }

    [Fact]
    public async Task A_change_is_found_at_once()
    {
        Assert.Empty(await IdsAsync("velvet"));

        var added = await AddAsync("Velvet gown", "فستان");

        Assert.Equal([added], await IdsAsync("velvet"));
    }

    private async Task<int> AddAsync(string nameEn, string nameAr, Func<ProductBody, ProductBody>? change = null)
    {
        var body = _catalog.Body(nameEn) with { NameAr = nameAr, DescriptionHtmlAr = "<p>وصف</p>", DescriptionHtmlEn = "<p>Text</p>" };
        return Id(await _catalog.PublishedAsync(change?.Invoke(body) ?? body));
    }

    private async Task<IEnumerable<int>> IdsAsync(string typed) => (await FindAsync(typed)).Hits.Select(hit => hit.ProductId);

    private async Task<SearchMatches> FindAsync(string typed)
    {
        await using var scope = _api.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<ISearchService>()
            .FindAsync(SearchPhrase.Parse(typed)!, TestContext.Current.CancellationToken);
    }
}
