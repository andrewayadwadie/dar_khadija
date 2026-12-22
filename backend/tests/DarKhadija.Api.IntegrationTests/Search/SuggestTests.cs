using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Search;

/// <summary>T017: GET /search/suggest, what the overlay shows while she types (008 FR-001, FR-004).</summary>
public sealed class SuggestTests(Backing backing) : IAsyncLifetime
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
    public async Task Up_to_six_products_come_back_in_the_asked_language_with_sold_out_last()
    {
        var sold = await AddAsync("Velvet", "مخمل", stock: 0); // The best match, but sold out.
        for (var number = 1; number <= 6; number++)
        {
            await AddAsync($"Velvet gown {number}", $"فستان مخمل {number}", compareAt: 1500);
        }

        var english = await SuggestAsync("velvet", "en");
        var products = english.GetProperty("products").EnumerateArray().ToList();
        Assert.Equal(6, products.Count);
        Assert.DoesNotContain(sold, products.Select(Id));
        Assert.StartsWith("Velvet gown", products[0].GetProperty("name").GetString(), StringComparison.Ordinal);
        Assert.Equal(1200m, products[0].GetProperty("price").GetDecimal());
        Assert.Equal(1500m, products[0].GetProperty("compareAtPrice").GetDecimal());
        Assert.StartsWith("velvet-gown", products[0].GetProperty("slug").GetString(), StringComparison.Ordinal);
        Assert.NotEmpty(products[0].GetProperty("image").GetProperty("url").GetString()!);
        Assert.StartsWith("فستان مخمل", (await SuggestAsync("velvet", "ar")).GetProperty("products")[0].GetProperty("name").GetString(), StringComparison.Ordinal);
        Assert.Empty(english.GetProperty("popular").EnumerateArray());

        var json = english.GetRawText();
        Assert.DoesNotContain("cost", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("stock", json, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Categories_match_by_either_name_with_main_ones_first_in_dashboard_order()
    {
        var abayas = await CategoryAsync("عبايات", "Abayas");
        var gowns = await CategoryAsync("فساتين طويلة", "Long gowns");
        await CategoryAsync("فساتين سهرة", "Evening", _catalog.CategoryId);
        await CategoryAsync("فساتين صيفية", "Summer", gowns);
        var hidden = await CategoryAsync("فساتين مخفية", "Hidden");
        (await _owner.PutAsync($"/categories/{hidden}", new CategoryBody("فساتين مخفية", "Hidden", IsActive: false))).Ok();

        Assert.Equal(["dresses", "long-gowns", "evening"], Categories(await SuggestAsync("فساتين")));
        Assert.Equal(["dresses", "long-gowns", "evening"], Categories(await SuggestAsync("الفساتين")));
        Assert.Equal(["abayas"], Categories(await SuggestAsync("abay")));
        Assert.Equal("عبايات", (await SuggestAsync("abay")).GetProperty("categories")[0].GetProperty("name").GetString());
        Assert.Equal(["summer"], Categories(await SuggestAsync("فساتين صيفيه")));
        Assert.True(abayas > 0);
    }

    [Fact]
    public async Task No_text_or_no_result_gives_the_first_three_main_categories()
    {
        await CategoryAsync("سهرة", "Evening", _catalog.CategoryId);
        await CategoryAsync("عبايات", "Abayas");
        await CategoryAsync("حقائب", "Bags");
        await CategoryAsync("أحذية", "Shoes");
        await AddAsync("Velvet gown", "فستان مخمل");

        foreach (var nothing in new[] { "zzzzzz", "", "   ", "?!", "v", "ف" })
        {
            var answer = await SuggestAsync(nothing);
            Assert.Empty(answer.GetProperty("products").EnumerateArray());
            Assert.Equal(["dresses", "abayas", "bags"], Categories(answer));
            Assert.Equal(JsonValueKind.Null, answer.GetProperty("didYouMean").ValueKind);
        }

        Assert.Equal(["dresses", "abayas", "bags"], Categories(await _api.ReadPublicAsync("/search/suggest")));

        // Products were found, so an unrelated category is not a suggestion.
        Assert.Empty(Categories(await SuggestAsync("velvet")));
    }

    [Theory]
    [InlineData("فستان سهره")]
    [InlineData("فُستان سَهرة")]
    [InlineData("فستـــان سهرة")]
    [InlineData("فستان سهرة أنيق")]
    [InlineData("فستان سهرة انيق")]
    public async Task Arabic_spellings_of_one_text_find_the_same_product(string typed)
    {
        var gown = await AddAsync("Evening gown", "فستان سهرة أنيق");

        var answer = await SuggestAsync(typed);

        Assert.Equal([gown], answer.GetProperty("products").EnumerateArray().Select(Id));
        Assert.Equal(JsonValueKind.Null, answer.GetProperty("didYouMean").ValueKind);
    }

    [Fact]
    public async Task A_typo_names_the_corrected_text_as_the_shop_writes_it()
    {
        var gown = await AddAsync("Evening gown", "فستان سهرة");

        var answer = await SuggestAsync("فستام سهره");

        Assert.Equal([gown], answer.GetProperty("products").EnumerateArray().Select(Id));
        Assert.Equal("فستان سهرة", answer.GetProperty("didYouMean").GetString());
    }

    [Fact]
    public async Task Hidden_products_never_appear_and_a_change_shows_at_once()
    {
        await _catalog.CreateAsync(_catalog.Body("Satin draft"));
        var shown = await AddAsync("Satin robe", "روب");
        Assert.Equal([shown], (await SuggestAsync("satin")).GetProperty("products").EnumerateArray().Select(Id));

        (await _owner.PostAsync($"/products/{shown}/archive")).Ok();

        Assert.Empty((await SuggestAsync("satin")).GetProperty("products").EnumerateArray());
    }

    [Fact]
    public async Task Too_many_calls_are_refused_but_a_listing_without_text_is_not_limited()
    {
        await using var limited = await AdminApi.StartAsync(backing, settings: new() { ["Search:ReadsPer10Seconds"] = "2" });
        await limited.ReadPublicAsync("/search/suggest?q=velvet");
        await limited.ReadPublicAsync("/products?q=velvet"); // Shares the limit.

        foreach (var path in new[] { "/search/suggest?q=velvet", "/products?q=velvet" })
        {
            var refused = await limited.ReadPublicFailureAsync(path);
            Assert.Equal((HttpStatusCode.TooManyRequests, "RATE_LIMITED"), refused);
        }

        await limited.ReadPublicAsync("/products");
        await limited.ReadPublicAsync("/products?q=");
    }

    private static IEnumerable<string?> Categories(JsonElement answer) =>
        answer.GetProperty("categories").EnumerateArray().Select(category => category.GetProperty("slug").GetString());

    private Task<JsonElement> SuggestAsync(string typed, string lang = "ar") =>
        _api.ReadPublicAsync($"/search/suggest?q={Uri.EscapeDataString(typed)}&lang={lang}");

    private async Task<int> CategoryAsync(string ar, string en, int? parent = null) =>
        Id((await _owner.PostAsync("/categories", new CategoryBody(ar, en, ParentId: parent))).Ok().Json);

    private async Task<int> AddAsync(string nameEn, string nameAr, int stock = 5, decimal? compareAt = null)
    {
        // The default descriptions share words with some searches here, so they are replaced.
        var product = await _catalog.PublishedAsync(_catalog.Body(nameEn) with
        {
            NameAr = nameAr,
            DescriptionHtmlAr = "<p>وصف</p>",
            DescriptionHtmlEn = "<p>Text</p>",
            CompareAtPrice = compareAt,
            CostPrice = 432,
        });
        if (stock > 0)
        {
            (await _owner.PutAsync($"/products/{Id(product)}/variants",
                new VariantsBody(Version(product), [], [], [new(null, null, stock)]))).Ok();
        }

        return Id(product);
    }
}
