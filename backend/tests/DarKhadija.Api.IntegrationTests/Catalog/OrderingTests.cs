using System.Diagnostics;
using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T039: the order of a category's products and of the best sellers (US3: FR-014, FR-015, SC-002).</summary>
public sealed class OrderingTests(Backing backing) : IAsyncLifetime
{
    private readonly StorefrontSpy _storefront = new();

    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _dresses = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: _storefront.Use);
        _owner = await _api.SignInAsOwnerAsync();
        _dresses = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    private static async Task<int[]> ProductsAsync(CatalogSetup catalog, int count, string prefix)
    {
        var ids = new int[count];
        for (var index = 0; index < count; index++)
        {
            ids[index] = Id(await catalog.CreateAsync(catalog.Body($"{prefix} {index}") with { Slug = $"{prefix}-{index}" }));
        }

        return ids;
    }

    private static int[] Ids(JsonElement list) => [.. list.EnumerateArray().Select(Id)];

    private string CategoryOrder => $"/categories/{_dresses.CategoryId}/products/order";

    [Fact]
    public async Task A_category_keeps_the_order_it_is_given_and_clears_its_pages()
    {
        var ids = await ProductsAsync(_dresses, 3, "dress");
        Assert.Equal(ids, Ids((await _owner.GetAsync(CategoryOrder)).Ok().Json));
        _storefront.Clear();

        var saved = (await _owner.PutAsync(CategoryOrder, new { ids = new[] { ids[2], ids[0], ids[1] } })).Ok().Json;

        Assert.Equal([ids[2], ids[0], ids[1]], Ids(saved));
        Assert.Equal([ids[2], ids[0], ids[1]], Ids((await _owner.GetAsync(CategoryOrder)).Ok().Json));
        Assert.Equal(["catalog", $"category:{_dresses.CategoryId}"], _storefront.Tags.Order());
    }

    [Fact]
    public async Task A_card_shows_the_first_picture_and_the_status()
    {
        var product = await _dresses.CreateWithPictureAsync();

        var card = Assert.Single((await _owner.GetAsync(CategoryOrder)).Ok().Json.EnumerateArray());

        Assert.Equal(Id(product), Id(card));
        Assert.Equal("Draft", card.GetProperty("status").GetString());
        Assert.Equal("Evening dress", card.GetProperty("nameEn").GetString());
        Assert.Equal(Id(product.GetProperty("images")[0]), Id(card.GetProperty("cover")));
    }

    public static TheoryData<string> WrongLists => ["missing", "extra", "repeated", "other category"];

    [Theory]
    [MemberData(nameof(WrongLists))]
    public async Task A_category_order_that_does_not_name_each_product_once_saves_nothing(string wrong)
    {
        var ids = await ProductsAsync(_dresses, 3, "dress");
        var bags = await CatalogSetup.StartAsync(_owner, "Bags");
        var bag = Id(await bags.CreateAsync(bags.Body("Bag") with { Slug = "bag" }));
        int[] order = wrong switch
        {
            "missing" => [ids[1], ids[0]],
            "extra" => [ids[2], ids[1], ids[0], 999_999],
            "repeated" => [ids[2], ids[1], ids[1]],
            _ => [ids[2], ids[1], bag],
        };
        _storefront.Clear();

        (await _owner.PutAsync(CategoryOrder, new { ids = order })).Refused(HttpStatusCode.Conflict, "ORDER_OUT_OF_DATE");

        Assert.Equal(ids, Ids((await _owner.GetAsync(CategoryOrder)).Ok().Json));
        Assert.Empty(_storefront.Tags);
    }

    [Fact]
    public async Task A_product_moved_to_another_category_goes_last_there()
    {
        var bags = await CatalogSetup.StartAsync(_owner, "Bags");
        var existing = await ProductsAsync(bags, 2, "bag");
        var dress = await _dresses.CreateAsync();

        (await _owner.PutAsync($"/products/{Id(dress)}", _dresses.Body() with { CategoryId = bags.CategoryId, RowVersion = Version(dress) })).Ok();

        int[] expected = [.. existing, Id(dress)];
        Assert.Equal(expected, Ids((await _owner.GetAsync($"/categories/{bags.CategoryId}/products/order")).Ok().Json));
        Assert.Empty((await _owner.GetAsync(CategoryOrder)).Ok().Json.EnumerateArray());
    }

    [Fact]
    public async Task Best_sellers_come_from_any_category_and_a_new_one_goes_last()
    {
        var bags = await CatalogSetup.StartAsync(_owner, "Bags");
        var dress = Id(await _dresses.CreateAsync());
        var bag = Id(await bags.CreateAsync(bags.Body("Bag") with { Slug = "bag" }));
        var scarf = Id(await bags.CreateAsync(bags.Body("Scarf") with { Slug = "scarf" }));
        Assert.Empty((await _owner.GetAsync("/best-sellers/order")).Ok().Json.EnumerateArray());

        _storefront.Clear();
        var flagged = (await _owner.PatchAsync($"/products/{dress}/best-seller", new { isBestSeller = true })).Ok().Json;
        Assert.True(flagged.GetProperty("isBestSeller").GetBoolean());
        Assert.Equal(["best-sellers", "catalog", "home", $"product:{dress}"], _storefront.Tags.Order());
        (await _owner.PatchAsync($"/products/{bag}/best-seller", new { isBestSeller = true })).Ok();
        Assert.Equal([dress, bag], Ids((await _owner.GetAsync("/best-sellers/order")).Ok().Json));

        _storefront.Clear();
        Assert.Equal([bag, dress], Ids((await _owner.PutAsync("/best-sellers/order", new { ids = new[] { bag, dress } })).Ok().Json));
        Assert.Equal(["best-sellers", "home"], _storefront.Tags.Order());

        (await _owner.PatchAsync($"/products/{scarf}/best-seller", new { isBestSeller = true })).Ok();
        Assert.Equal([bag, dress, scarf], Ids((await _owner.GetAsync("/best-sellers/order")).Ok().Json));

        (await _owner.PatchAsync($"/products/{bag}/best-seller", new { isBestSeller = false })).Ok();
        Assert.Equal([dress, scarf], Ids((await _owner.GetAsync("/best-sellers/order")).Ok().Json));
        Assert.False((await _owner.GetAsync($"/products/{bag}")).Ok().Json.GetProperty("isBestSeller").GetBoolean());
    }

    [Theory]
    [MemberData(nameof(WrongLists))]
    public async Task A_best_sellers_order_that_does_not_name_each_once_saves_nothing(string wrong)
    {
        var ids = await ProductsAsync(_dresses, 4, "dress");
        foreach (var id in ids[..3])
        {
            (await _owner.PatchAsync($"/products/{id}/best-seller", new { isBestSeller = true })).Ok();
        }

        int[] order = wrong switch
        {
            "missing" => [ids[1], ids[0]],
            "extra" => [ids[2], ids[1], ids[0], 999_999],
            "repeated" => [ids[2], ids[1], ids[1]],
            _ => [ids[2], ids[1], ids[3]], // Not a best seller.
        };
        _storefront.Clear();

        (await _owner.PutAsync("/best-sellers/order", new { ids = order })).Refused(HttpStatusCode.Conflict, "ORDER_OUT_OF_DATE");

        Assert.Equal(ids[..3], Ids((await _owner.GetAsync("/best-sellers/order")).Ok().Json));
        Assert.Empty(_storefront.Tags);
    }

    [Fact]
    public async Task Unknown_categories_and_products_are_not_found()
    {
        (await _owner.GetAsync("/categories/999999/products/order")).Refused(HttpStatusCode.NotFound, "CATEGORY_NOT_FOUND");
        (await _owner.PutAsync("/categories/999999/products/order", new { ids = Array.Empty<int>() }))
            .Refused(HttpStatusCode.NotFound, "CATEGORY_NOT_FOUND");
        (await _owner.PatchAsync("/products/999999/best-seller", new { isBestSeller = true }))
            .Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
    }

    [Fact]
    public async Task Saving_the_order_of_100_products_takes_under_a_second()
    {
        var ids = await ProductsAsync(_dresses, 100, "dress");
        await _owner.PutAsync(CategoryOrder, new { ids }); // Warm up the route and the query plans.

        var start = Stopwatch.GetTimestamp();
        var saved = (await _owner.PutAsync(CategoryOrder, new { ids = Enumerable.Reverse(ids).ToArray() })).Ok().Json;
        var took = Stopwatch.GetElapsedTime(start);

        Assert.Equal(Enumerable.Reverse(ids), Ids(saved));
        Assert.InRange(took.TotalSeconds, 0, 1);
    }
}
