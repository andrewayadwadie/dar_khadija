using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

/// <summary>T018: GET /products with text, and without any scope (008 FR-003, FR-005, FR-007).</summary>
public sealed class ProductTextListTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Text_lists_the_best_match_first_with_sold_out_last_and_another_sort_replaces_that()
    {
        var inName = await AddAsync("Summer linen", 100);
        var exactSold = await AddAsync("Linen", 50, stock: 0);
        var prefix = await AddAsync("Linen trousers", 300);
        var exact = await AddAsync("LINEN", 200);
        await AddAsync("Velvet gown", 10);

        Assert.Equal([exact, prefix, inName, exactSold], await IdsAsync("?q=linen"));
        Assert.Equal([exact, prefix, inName, exactSold], await IdsAsync("?q=linen&sort=recommended"));
        Assert.Equal([inName, exact, prefix, exactSold], await IdsAsync("?q=linen&sort=price_asc"));
        Assert.Equal([prefix, exact, inName, exactSold], await IdsAsync("?q=linen&sort=price_desc"));

        var page = await ReadAsync("?q=linen");
        Assert.Equal(4, page.GetProperty("total").GetInt32());
        Assert.Equal(JsonValueKind.Null, page.GetProperty("didYouMean").ValueKind);
        Assert.DoesNotContain("cost", page.GetRawText(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Pages_of_a_text_never_repeat_or_skip_a_product()
    {
        var ids = new List<int>();
        for (var number = 1; number <= 5; number++)
        {
            ids.Add(await AddAsync("Linen shirt", 100, stock: number % 2));
        }

        var paged = new List<int>();
        for (var page = 1; page <= 3; page++)
        {
            var answer = await ReadAsync($"?q=linen&page={page}&pageSize=2");
            Assert.Equal(5, answer.GetProperty("total").GetInt32());
            paged.AddRange(Ids(answer));
        }

        Assert.Equal(await IdsAsync("?q=linen"), paged);
        Assert.Equal(ids.Order(), paged.Order());
        Assert.Empty(await IdsAsync("?q=linen&page=4&pageSize=2"));
    }

    [Fact]
    public async Task Text_combines_with_a_category_a_collection_and_the_chips()
    {
        var bags = Id((await _owner.PostAsync("/categories", new CategoryBody("حقائب", "Bags"))).Ok().Json);
        var dress = await AddAsync("Linen dress", 100);
        var bag = await AddAsync("Linen bag", 200, change: body => body with { CategoryId = bags, CompareAtPrice = 260 });

        Assert.Equal([dress], await IdsAsync("?q=linen&category=dresses"));
        Assert.Equal([bag], await IdsAsync("?q=linen&category=bags"));
        Assert.Equal([bag], await IdsAsync("?q=linen&onSale=true"));
        (await _owner.PatchAsync($"/products/{dress}/best-seller", new { isBestSeller = true })).Ok();
        Assert.Equal([dress], await IdsAsync("?q=linen&collection=best-sellers"));
    }

    [Fact]
    public async Task Without_a_scope_or_with_text_that_says_nothing_the_whole_visible_shop_is_listed()
    {
        var older = await AddAsync("Older", 100);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var star = await AddAsync("Star", 100);
        (await _owner.PatchAsync($"/products/{star}/best-seller", new { isBestSeller = true })).Ok();
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var newest = await AddAsync("Newest", 100);
        var sold = await AddAsync("Sold", 100, stock: 0);
        await _catalog.CreateAsync(_catalog.Body("Draft"));

        foreach (var query in new[] { "", "?q=", "?q=%20%20", "?q=!!", "?q=o" })
        {
            Assert.Equal([star, newest, older, sold], await IdsAsync(query));
        }
    }

    [Fact]
    public async Task A_typo_lists_the_corrected_matches_and_names_the_text()
    {
        var chiffon = await AddAsync("Chiffon", 100);

        var page = await ReadAsync("?q=chifon");

        Assert.Equal([chiffon], Ids(page));
        Assert.Equal("chiffon", page.GetProperty("didYouMean").GetString());
        Assert.Empty(await IdsAsync("?q=zzzzzz"));
    }

    [Fact]
    public async Task A_category_with_a_collection_is_still_refused()
    {
        var failure = await _api.ReadPublicFailureAsync("/products?q=linen&category=dresses&collection=new");

        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), failure);
    }

    private async Task<int> AddAsync(string name, decimal price, int stock = 5, Func<ProductBody, ProductBody>? change = null)
    {
        var body = _catalog.Body(name) with { Price = price, CostPrice = 9 };
        var product = await _catalog.PublishedAsync(change?.Invoke(body) ?? body);
        if (stock > 0)
        {
            (await _owner.PutAsync($"/products/{Id(product)}/variants",
                new VariantsBody(Version(product), [], [], [new(null, null, stock)]))).Ok();
        }

        return Id(product);
    }

    private static List<int> Ids(JsonElement page) => [.. page.GetProperty("items").EnumerateArray().Select(Id)];

    private async Task<List<int>> IdsAsync(string query) => Ids(await ReadAsync(query));

    private Task<JsonElement> ReadAsync(string query) => _api.ReadPublicAsync("/products" + query);
}
