using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Storefront.Products;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

/// <summary>007 T044: GET /products/{slug}/similar, the "You may also like" row (US6, FR-007).</summary>
public sealed class SimilarProductsTests(Backing backing) : IAsyncLifetime
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };

    private readonly StorefrontSpy _spy = new();
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: _spy.Use);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Related_products_rank_by_stock_then_shared_tags_category_best_seller_newest_and_id()
    {
        var evening = await TagAsync("سهرة", "Evening", "evening");
        var satin = await TagAsync("ساتان", "Satin", "satin");
        var cotton = await TagAsync("قطن", "Cotton", "cotton");
        var bags = await CategoryAsync("حقائب", "Bags");
        var hidden = await CategoryAsync("مخفي", "Hidden");

        await ProductAsync("Gown", "gown", tags: [evening, satin]);
        var older = await ProductAsync("Older", tags: [cotton]);
        var olderTwin = await ProductAsync("Older twin");
        var bestSeller = await ProductAsync("Best seller");
        (await _owner.PatchAsync($"/products/{bestSeller}/best-seller", new { isBestSeller = true })).Ok();
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var newer = await ProductAsync("Newer");
        var twoTagsElsewhere = await ProductAsync("Bag two tags", category: bags, tags: [satin, evening], stock: 2);
        var oneTag = await ProductAsync("One tag", tags: [evening]);
        var oneTagElsewhere = await ProductAsync("Bag one tag", category: bags, tags: [satin]);
        var soldOut = await ProductAsync("Sold out", tags: [evening, satin], stock: 0);
        await ProductAsync("Unrelated bag", category: bags, tags: [cotton]);
        await ProductAsync("Hidden", category: hidden, tags: [evening, satin]);
        (await _owner.PutAsync($"/categories/{hidden}", new CategoryBody("مخفي", "Hidden", IsActive: false))).Ok();
        await _catalog.CreateAsync(_catalog.Body("Draft") with { TagIds = [evening, satin] });

        var cards = await SimilarAsync("gown");
        Assert.Equal(
            [twoTagsElsewhere, oneTag, oneTagElsewhere, bestSeller, newer, older, olderTwin, soldOut],
            cards.Select(card => card.Id));
        Assert.Equal(2, cards[0].LowStockLeft);
        Assert.All(cards.Skip(1), card => Assert.Null(card.LowStockLeft));
        Assert.False(cards[^1].InStock);
        Assert.Equal("Bags", (await SimilarAsync("gown", language: "en"))[0].CategoryName);
        Assert.Equal([twoTagsElsewhere, oneTag], (await SimilarAsync("gown", "&take=2")).Select(card => card.Id));

        var answer = await _api.ReadPublicAsync("/products/gown/similar");
        Assert.All(answer.EnumerateArray(), card =>
        {
            Assert.False(card.TryGetProperty("costPrice", out _));
            Assert.False(card.TryGetProperty("stockQuantity", out _));
        });
    }

    [Fact]
    public async Task At_most_twelve_come_back_and_bad_requests_are_refused()
    {
        await ProductAsync("Gown", "gown");
        for (var i = 1; i <= 13; i++)
        {
            await ProductAsync($"Dress {i}");
        }

        Assert.Equal(12, (await SimilarAsync("gown")).Count);
        Assert.Equal(12, (await SimilarAsync("gown", "&take=50")).Count);
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), await _api.ReadPublicFailureAsync("/products/gown/similar?take=0"));
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), await _api.ReadPublicFailureAsync("/products/Bad_Slug/similar"));
        Assert.Equal((HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND"), await _api.ReadPublicFailureAsync("/products/missing/similar"));
    }

    [Fact]
    public async Task A_hidden_product_has_no_similar_row_and_a_lone_product_has_an_empty_one()
    {
        await _catalog.CreateAsync(_catalog.Body("Draft gown") with { Slug = "draft-gown" });
        Assert.Equal((HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND"), await _api.ReadPublicFailureAsync("/products/draft-gown/similar"));

        await ProductAsync("Gown", "gown");
        Assert.Empty(await SimilarAsync("gown"));
    }

    [Fact]
    public async Task A_product_save_and_a_stock_change_refresh_the_cached_row()
    {
        await ProductAsync("Gown", "gown");
        var other = await _catalog.PublishedAsync(_catalog.Body("Other") with { Slug = "other" });
        var first = Assert.Single(await SimilarAsync("gown"));
        Assert.Equal(("فستان سهرة", false), (first.Name, first.InStock));

        _spy.Clear();
        var variant = Id(other.GetProperty("variants")[0]);
        (await _owner.PostAsync($"/variants/{variant}/stock-adjust", new { change = 3, reason = "Restock", note = (string?)null })).Ok();
        Assert.Contains("catalog", _spy.Tags);
        Assert.Equal(3, Assert.Single(await SimilarAsync("gown")).LowStockLeft);

        var current = (await _owner.GetAsync($"/products/{Id(other)}")).Ok().Json;
        (await _owner.PutAsync($"/products/{Id(other)}", _catalog.Body("Other") with
        {
            NameAr = "فستان ساتان", Slug = "other", RowVersion = Version(current),
        })).Ok();
        Assert.Equal("فستان ساتان", Assert.Single(await SimilarAsync("gown")).Name);
    }

    private async Task<int> TagAsync(string ar, string en, string slug) =>
        Id((await _owner.PostAsync("/lookups/tags", new LookupBody(ar, en, slug))).Ok().Json);

    private async Task<int> CategoryAsync(string ar, string en) =>
        Id((await _owner.PostAsync("/categories", new CategoryBody(ar, en))).Ok().Json);

    /// <summary>Published with one choice, which has <paramref name="stock"/> pieces.</summary>
    private async Task<int> ProductAsync(
        string name, string? slug = null, int? category = null, IReadOnlyList<int>? tags = null, int stock = 8)
    {
        var product = await _catalog.PublishedAsync(_catalog.Body(name) with
        {
            Slug = slug, CategoryId = category ?? _catalog.CategoryId, TagIds = tags,
        });
        if (stock > 0)
        {
            (await _owner.PutAsync($"/products/{Id(product)}/variants",
                new VariantsBody(Version(product), [], [], [new(null, null, stock)]))).Ok();
        }

        return Id(product);
    }

    private async Task<List<ProductCardView>> SimilarAsync(string slug, string query = "", string language = "ar") =>
        (await _api.ReadPublicAsync($"/products/{slug}/similar?lang={language}{query}")).Deserialize<List<ProductCardView>>(Json)!;
}
