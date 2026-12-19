using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T057: the product list, duplicate and bulk actions (US6: FR-004, FR-014, FR-015).</summary>
public sealed class ProductListTests(Backing backing) : IAsyncLifetime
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

    [Theory]
    [InlineData("اميره")]
    [InlineData("أميرة")]
    [InlineData("الأميرة")]
    [InlineData("فستان اميرة")]
    public async Task Search_finds_arabic_however_alef_and_taa_marbuta_are_written(string typed)
    {
        var princess = Id(await _dresses.CreateAsync(_dresses.Body("Princess dress") with { NameAr = "فستان الأميرة", Slug = "princess" }));
        await _dresses.CreateAsync(_dresses.Body("Plain dress") with { NameAr = "فستان بسيط", Slug = "plain" });

        var found = await ListAsync($"q={Uri.EscapeDataString(typed)}");

        Assert.Equal([princess], Ids(found));
    }

    [Fact]
    public async Task Search_finds_english_words_and_a_sku()
    {
        var princess = await _dresses.CreateAsync(_dresses.Body("Princess dress") with { Slug = "princess" });
        await _dresses.CreateAsync(_dresses.Body("Plain dress") with { Slug = "plain" });
        var sku = princess.GetProperty("variants")[0].GetProperty("sku").GetString()!;

        Assert.Equal([Id(princess)], Ids(await ListAsync("q=PRINCESS")));
        Assert.Equal([Id(princess)], Ids(await ListAsync($"q={sku.ToLowerInvariant()}")));
    }

    [Fact]
    public async Task Filters_by_category_status_and_best_seller()
    {
        var bags = await CatalogSetup.StartAsync(_owner, "Bags");
        var draft = Id(await _dresses.CreateAsync(_dresses.Body("Draft") with { Slug = "draft" }));
        var active = Id(await _dresses.PublishedAsync(_dresses.Body("Active") with { Slug = "active" }));
        var bag = Id(await bags.CreateAsync(bags.Body("Bag") with { Slug = "bag" }));
        (await _owner.PatchAsync($"/products/{bag}/best-seller", new { isBestSeller = true })).Ok();

        Assert.Equal([draft, active], Ids(await ListAsync($"categoryId={_dresses.CategoryId}&sort=Oldest")));
        Assert.Equal([active], Ids(await ListAsync("status=Active")));
        Assert.Equal([bag, draft], Ids(await ListAsync("status=Draft&sort=Newest")));
        Assert.Equal([bag], Ids(await ListAsync("isBestSeller=true")));
        Assert.Equal([draft, active], Ids(await ListAsync("isBestSeller=false&sort=Oldest")));
    }

    [Fact]
    public async Task Filters_by_low_stock_and_out_of_stock()
    {
        var plenty = await WithStockAsync("plenty", 50);
        var low = await WithStockAsync("low", 2);
        var none = await WithStockAsync("none", 0);

        Assert.Equal([low, none], Ids(await ListAsync("stock=Low&sort=Oldest")));
        Assert.Equal([none], Ids(await ListAsync("stock=Out")));

        var row = Assert.Single(Items(await ListAsync($"q=plenty")));
        Assert.Equal(plenty, Id(row));
        Assert.Equal(50, row.GetProperty("stock").GetInt32());
        Assert.False(row.GetProperty("isLowStock").GetBoolean());
    }

    [Fact]
    public async Task A_row_shows_the_cover_category_price_and_stock()
    {
        var product = await _dresses.PublishedAsync(_dresses.Body("Covered") with { Slug = "covered", Price = 950 });

        var row = Assert.Single(Items(await ListAsync()));

        Assert.Equal(Id(product), Id(row));
        Assert.Equal("Covered", row.GetProperty("nameEn").GetString());
        Assert.Equal("Dresses", row.GetProperty("categoryNameEn").GetString());
        Assert.Equal("فساتين", row.GetProperty("categoryNameAr").GetString());
        Assert.Equal(950m, row.GetProperty("price").GetDecimal());
        Assert.Equal("Active", row.GetProperty("status").GetString());
        Assert.Equal(0, row.GetProperty("stock").GetInt32());
        Assert.True(row.GetProperty("isLowStock").GetBoolean());
        Assert.Equal(Id(product.GetProperty("images")[0]), Id(row.GetProperty("cover")));
    }

    [Fact]
    public async Task Sorts_by_price_and_name_and_pages()
    {
        var dear = Id(await _dresses.CreateAsync(_dresses.Body("B dear") with { NameAr = "ب", Slug = "dear", Price = 3000 }));
        var cheap = Id(await _dresses.CreateAsync(_dresses.Body("C cheap") with { NameAr = "ج", Slug = "cheap", Price = 500 }));
        var middle = Id(await _dresses.CreateAsync(_dresses.Body("A middle") with { NameAr = "أ", Slug = "middle", Price = 1500 }));

        Assert.Equal([cheap, middle, dear], Ids(await ListAsync("sort=PriceAsc")));
        Assert.Equal([dear, middle, cheap], Ids(await ListAsync("sort=PriceDesc")));
        Assert.Equal([middle, dear, cheap], Ids(await ListAsync("sort=Name")));
        Assert.Equal([middle, cheap, dear], Ids(await ListAsync("sort=Newest")));

        var second = await ListAsync("sort=PriceAsc&page=2&pageSize=2");
        Assert.Equal([dear], Ids(second));
        Assert.Equal(3, second.GetProperty("total").GetInt32());

        (await _owner.GetAsync("/products?pageSize=500")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task Duplicate_gives_a_draft_with_a_new_slug_copied_pictures_and_new_variants_without_stock()
    {
        var colors = new[] { await _dresses.LookupAsync("colors", 0), await _dresses.LookupAsync("colors", 1) };
        var size = await _dresses.LookupAsync("sizes", 1);
        var source = await _dresses.CreateWithPictureAsync(_dresses.Body() with { Slug = "evening-dress", CostPrice = 400, SearchKeywordsAr = "سهرة" });
        source = (await _owner.PutAsync($"/products/{Id(source)}/variants", new VariantsBody(
            Version(source), colors, [size], [new(colors[0], size, 4), new(colors[1], size, 0, IsActive: false)]))).Ok().Json;
        var picture = Id(source.GetProperty("images")[0]);
        (await _owner.PatchAsync($"/products/{Id(source)}/images/{picture}", new { altAr = "صورة", altEn = "Picture", colorId = colors[0] })).Ok();
        source = (await _owner.PostAsync($"/products/{Id(source)}/publish")).Ok().Json;
        (await _owner.PatchAsync($"/products/{Id(source)}/best-seller", new { isBestSeller = true })).Ok();
        _storefront.Clear();

        var copy = (await _owner.PostAsync($"/products/{Id(source)}/duplicate")).Ok().Json;

        Assert.NotEqual(Id(source), Id(copy));
        Assert.Equal("Draft", copy.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, copy.GetProperty("publishedAt").ValueKind);
        Assert.False(copy.GetProperty("isBestSeller").GetBoolean());
        Assert.Equal("evening-dress-2", copy.GetProperty("slug").GetString());
        Assert.Equal("Evening dress", copy.GetProperty("nameEn").GetString());
        Assert.Equal(400m, copy.GetProperty("costPrice").GetDecimal());
        Assert.Equal(source.GetProperty("displayOrder").GetInt32() + 1, copy.GetProperty("displayOrder").GetInt32());

        var variants = copy.GetProperty("variants").EnumerateArray().ToList();
        Assert.Equal(2, variants.Count);
        Assert.All(variants, variant => Assert.Equal(0, variant.GetProperty("stockQuantity").GetInt32()));
        Assert.All(variants, variant => Assert.StartsWith($"DK-{Id(copy)}-", variant.GetProperty("sku").GetString(), StringComparison.Ordinal));
        Assert.Equal([true, false], variants.Select(variant => variant.GetProperty("isActive").GetBoolean()));
        Assert.Equal(colors, variants.Select(variant => variant.GetProperty("colorId").GetInt32()));

        var image = Assert.Single(copy.GetProperty("images").EnumerateArray());
        var original = source.GetProperty("images")[0];
        Assert.NotEqual(Id(original), Id(image));
        Assert.NotEqual(original.GetProperty("url").GetString(), image.GetProperty("url").GetString());
        Assert.Contains($"products/{Id(copy)}/", image.GetProperty("url").GetString(), StringComparison.Ordinal);
        Assert.Equal(("صورة", "Picture", colors[0]), (image.GetProperty("altAr").GetString(), image.GetProperty("altEn").GetString(), image.GetProperty("colorId").GetInt32()));
        Assert.All(Widths(image), width => Assert.Equal(
            File.ReadAllBytes(PathOf(original.GetProperty("url").GetString()!, width)),
            File.ReadAllBytes(PathOf(image.GetProperty("url").GetString()!, width))));

        Assert.Equal([Id(copy)], Ids(await ListAsync("q=evening&status=Draft")));
        Assert.Empty(_storefront.Tags);

        (await _owner.PostAsync("/products/999999/duplicate")).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
    }

    [Fact]
    public async Task Bulk_deactivate_archives_and_keeps_the_slug_stock_and_best_seller_place()
    {
        var ids = new List<int>();
        for (var index = 0; index < 3; index++)
        {
            var product = await _dresses.PublishedAsync(_dresses.Body($"Live {index}") with { Slug = $"live-{index}" });
            (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [], [], [new(null, null, 7)]))).Ok();
            (await _owner.PatchAsync($"/products/{Id(product)}/best-seller", new { isBestSeller = true })).Ok();
            ids.Add(Id(product));
        }

        _storefront.Clear();

        var result = (await BulkAsync(new { ids, action = "Deactivate" })).Ok().Json;

        Assert.Equal(ids, Numbers(result.GetProperty("updated")));
        Assert.Empty(result.GetProperty("skipped").EnumerateArray());
        for (var index = 0; index < 3; index++)
        {
            var product = (await _owner.GetAsync($"/products/{ids[index]}")).Ok().Json;
            Assert.Equal("Archived", product.GetProperty("status").GetString());
            Assert.Equal($"live-{index}", product.GetProperty("slug").GetString());
            Assert.Equal(7, product.GetProperty("variants")[0].GetProperty("stockQuantity").GetInt32());
        }

        Assert.Equal(ids, Ids((await _owner.GetAsync("/best-sellers/order")).Ok().Json));
        Assert.Contains("catalog", _storefront.Tags);
        Assert.Contains($"product:{ids[0]}", _storefront.Tags);
    }

    [Fact]
    public async Task Bulk_activate_skips_products_that_fail_the_publish_checks_and_says_what_is_missing()
    {
        var complete = Id(await _dresses.PublishedAsync(_dresses.Body("Complete") with { Slug = "complete" }));
        (await _owner.PostAsync($"/products/{complete}/archive")).Ok();
        var bare = Id(await _dresses.CreateAsync(_dresses.Body("Bare") with { Slug = "bare" }));
        (await _owner.PostAsync($"/products/{bare}/archive")).Ok();

        var result = (await BulkAsync(new { ids = new[] { complete, bare, 999_999 }, action = "Activate" })).Ok().Json;

        Assert.Equal([complete], Numbers(result.GetProperty("updated")));
        var skipped = result.GetProperty("skipped").EnumerateArray().ToList();
        Assert.Equal(2, skipped.Count);
        Assert.Equal(bare, Id(skipped[0]));
        Assert.Equal("PRODUCT_NOT_PUBLISHABLE", skipped[0].GetProperty("code").GetString());
        Assert.Equal(["image"], skipped[0].GetProperty("missing").EnumerateArray().Select(item => item.GetString()));
        Assert.Equal((999_999, "PRODUCT_NOT_FOUND"), (Id(skipped[1]), skipped[1].GetProperty("code").GetString()));

        Assert.Equal("Active", (await _owner.GetAsync($"/products/{complete}")).Ok().Json.GetProperty("status").GetString());
        var left = (await _owner.GetAsync($"/products/{bare}")).Ok().Json;
        Assert.Equal("Archived", left.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, left.GetProperty("publishedAt").ValueKind);
    }

    [Fact]
    public async Task Bulk_move_puts_the_products_last_in_the_new_category_in_the_order_sent()
    {
        var bags = await CatalogSetup.StartAsync(_owner, "Bags");
        var bag = Id(await bags.CreateAsync(bags.Body("Bag") with { Slug = "bag" }));
        var first = Id(await _dresses.CreateAsync(_dresses.Body("First") with { Slug = "first" }));
        var second = Id(await _dresses.CreateAsync(_dresses.Body("Second") with { Slug = "second" }));
        _storefront.Clear();

        var result = (await BulkAsync(new { ids = new[] { second, first }, action = "Move", categoryId = bags.CategoryId })).Ok().Json;

        Assert.Equal([second, first], Numbers(result.GetProperty("updated")));
        Assert.Equal([bag, second, first], Ids((await _owner.GetAsync($"/categories/{bags.CategoryId}/products/order")).Ok().Json));
        Assert.Empty((await _owner.GetAsync($"/categories/{_dresses.CategoryId}/products/order")).Ok().Json.EnumerateArray());
        Assert.Equal([bag, first, second], Ids(await ListAsync("q=bags&sort=Oldest"))); // The new category's name finds them.
        Assert.Contains("catalog", _storefront.Tags);

        (await BulkAsync(new { ids = new[] { first }, action = "Move" })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await BulkAsync(new { ids = new[] { first }, action = "Move", categoryId = 999_999 })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task Bulk_best_seller_adds_them_last_and_can_take_them_off()
    {
        var already = Id(await _dresses.CreateAsync(_dresses.Body("Already") with { Slug = "already" }));
        (await _owner.PatchAsync($"/products/{already}/best-seller", new { isBestSeller = true })).Ok();
        var first = Id(await _dresses.CreateAsync(_dresses.Body("First") with { Slug = "first" }));
        var second = Id(await _dresses.CreateAsync(_dresses.Body("Second") with { Slug = "second" }));
        _storefront.Clear();

        (await BulkAsync(new { ids = new[] { second, already, first }, action = "BestSeller", isBestSeller = true })).Ok();

        Assert.Equal([already, second, first], Ids((await _owner.GetAsync("/best-sellers/order")).Ok().Json));
        Assert.Contains("best-sellers", _storefront.Tags);

        (await BulkAsync(new { ids = new[] { already }, action = "BestSeller", isBestSeller = false })).Ok();
        Assert.Equal([second, first], Ids((await _owner.GetAsync("/best-sellers/order")).Ok().Json));

        (await BulkAsync(new { ids = new[] { first }, action = "BestSeller" })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task A_bulk_action_needs_some_ids_and_catalogue_write_access()
    {
        (await BulkAsync(new { ids = Array.Empty<int>(), action = "Activate" })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await BulkAsync(new { ids = Enumerable.Range(1, 201).ToArray(), action = "Activate" })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        await _api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        var support = await _api.SignInAsync("staff@example.com");
        var product = Id(await _dresses.CreateAsync());
        Assert.Equal(HttpStatusCode.Forbidden, (await support.PostAsync("/products/bulk", new { ids = new[] { product }, action = "Deactivate" })).Status);
        Assert.Equal(HttpStatusCode.Forbidden, (await support.PostAsync($"/products/{product}/duplicate")).Status);
        Assert.Equal([product], Ids((await support.GetAsync("/products")).Ok().Json));
    }

    private Task<Answer> BulkAsync(object body) => _owner.PostAsync("/products/bulk", body);

    private async Task<JsonElement> ListAsync(string query = "") =>
        (await _owner.GetAsync($"/products?{query}")).Ok().Json;

    private async Task<int> WithStockAsync(string name, int stock)
    {
        var product = await _dresses.CreateAsync(_dresses.Body(name) with { Slug = name });
        (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [], [], [new(null, null, stock)]))).Ok();
        return Id(product);
    }

    private static List<JsonElement> Items(JsonElement page) => [.. page.GetProperty("items").EnumerateArray()];

    private static int[] Ids(JsonElement pageOrList) =>
        [.. (pageOrList.ValueKind == JsonValueKind.Array ? pageOrList : pageOrList.GetProperty("items")).EnumerateArray().Select(Id)];

    /// <summary>The file of one width of a picture, whose address is that of the widest.</summary>
    private string PathOf(string url, int width) => Path.Combine(
        _api.UploadsFolder, System.Text.RegularExpressions.Regex.Replace(url[(AdminApi.ImagesAddress.Length + 1)..], @"-\d+\.webp$", $"-{width}.webp"));

    private static List<int> Widths(JsonElement image) => [.. image.GetProperty("widths").EnumerateArray().Select(width => width.GetInt32())];

    private static int[] Numbers(JsonElement list) => [.. list.EnumerateArray().Select(item => item.GetInt32())];
}
