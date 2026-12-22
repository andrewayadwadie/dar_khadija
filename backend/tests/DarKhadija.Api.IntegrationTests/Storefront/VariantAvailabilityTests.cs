using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

public sealed class VariantAvailabilityTests(Backing backing) : IAsyncLifetime
{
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
    public async Task Shows_only_active_choices_in_dashboard_order_and_never_exposes_regular_stock()
    {
        var product = await _catalog.CreateWithPictureAsync(_catalog.Body() with { CostPrice = 721 });
        var id = Id(product);
        var firstColor = await _catalog.LookupAsync("colors");
        var secondColor = await _catalog.LookupAsync("colors", 1);
        var firstSize = await _catalog.LookupAsync("sizes");
        var secondSize = await _catalog.LookupAsync("sizes", 1);
        var retiredSize = await _catalog.LookupAsync("sizes", 2);
        int[] colors = [secondColor, firstColor];
        VariantRowBody[] rows =
        [
            new(firstColor, firstSize, 2), new(firstColor, secondSize, 12),
            new(secondColor, firstSize, 0), new(secondColor, secondSize, 9, IsActive: false),
        ];
        var first = (await _owner.PutAsync($"/products/{id}/variants", new VariantsBody(
            Version(product), colors, [retiredSize, secondSize, firstSize],
            [.. rows, new(firstColor, retiredSize, 7), new(secondColor, retiredSize, 0)]))).Ok().Json;
        var retired = Id(first.GetProperty("variants").EnumerateArray().Single(row =>
            row.GetProperty("colorId").GetInt32() == firstColor && row.GetProperty("sizeId").GetInt32() == retiredSize));
        (await _owner.PutAsync($"/products/{id}/variants", new VariantsBody(
            Version(first), colors, [secondSize, firstSize], rows))).Ok();
        (await _owner.PostAsync($"/products/{id}/publish")).Ok();

        var english = await AvailabilityAsync(id, "en");
        var arabic = await AvailabilityAsync(id);
        var options = english.GetProperty("options");
        var colorOptions = options.GetProperty("colors").EnumerateArray().ToList();
        Assert.Equal([firstColor, secondColor], colorOptions.Select(Id));
        Assert.True(colorOptions[0].GetProperty("available").GetBoolean());
        Assert.False(colorOptions[1].GetProperty("available").GetBoolean());
        Assert.NotEqual(colorOptions[0].GetProperty("name").GetString(),
            arabic.GetProperty("options").GetProperty("colors")[0].GetProperty("name").GetString());
        Assert.Equal([firstSize, secondSize], options.GetProperty("sizes").EnumerateArray().Select(Id));
        var variants = english.GetProperty("variants").EnumerateArray().ToList();
        Assert.Equal(3, variants.Count);
        Assert.DoesNotContain(variants, row => Id(row) == retired);
        var low = Assert.Single(variants, row => row.TryGetProperty("lowStockCount", out _));
        Assert.Equal(2, low.GetProperty("lowStockCount").GetInt32());
        Assert.Equal(2, variants.Count(row => row.GetProperty("inStock").GetBoolean()));
        Assert.All(variants, row => Assert.All(row.EnumerateObject(), field =>
            Assert.True(field.Name is "id" or "colorId" or "sizeId" or "inStock" or "lowStockCount", field.Name)));
        Assert.DoesNotContain("costPrice", english.GetRawText(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Stock_and_threshold_changes_clear_cached_availability()
    {
        var product = await _catalog.PublishedAsync();
        var id = Id(product);
        var variant = Id(product.GetProperty("variants")[0]);
        Assert.False(Choice(await AvailabilityAsync(id)).GetProperty("inStock").GetBoolean());

        _spy.Clear();
        (await _owner.PostAsync($"/variants/{variant}/stock-adjust", new { change = 3, reason = "Restock", note = (string?)null })).Ok();
        Assert.Contains($"product:{id}", _spy.Tags);
        Assert.Equal(3, Choice(await AvailabilityAsync(id)).GetProperty("lowStockCount").GetInt32());

        _spy.Clear();
        var governorates = (await _owner.GetAsync("/governorates")).Ok().Json.EnumerateArray();
        (await _owner.PutAsync("/settings/shipping", new ShippingBody(LowStockThreshold: 3)
        {
            Governorates = [.. governorates.Select(row => new GovernorateBody(Id(row)))],
        })).Ok();
        Assert.Contains("settings", _spy.Tags);
        var current = Choice(await AvailabilityAsync(id));
        Assert.True(current.GetProperty("inStock").GetBoolean());
        Assert.False(current.TryGetProperty("lowStockCount", out _));
    }

    [Fact]
    public async Task Reducing_stock_refreshes_the_detail_and_availability_caches()
    {
        const string slug = "stock-refresh-dress";
        var product = await _catalog.CreateWithPictureAsync(_catalog.Body() with { Slug = slug });
        var id = Id(product);
        var small = await _catalog.LookupAsync("sizes");
        var medium = await _catalog.LookupAsync("sizes", 1);
        var stocked = (await _owner.PutAsync($"/products/{id}/variants", new VariantsBody(
            Version(product), [], [small, medium], [new(null, small, 8), new(null, medium, 5)]))).Ok().Json;
        (await _owner.PostAsync($"/products/{id}/publish")).Ok();
        var variantIds = stocked.GetProperty("variants").EnumerateArray()
            .ToDictionary(row => row.GetProperty("sizeId").GetInt32(), Id);

        Assert.All(await DetailVariantsAsync(), row => Assert.Equal("inStock", row.GetProperty("stock").GetString()));
        Assert.All((await AvailabilityAsync(id)).GetProperty("variants").EnumerateArray(),
            row => Assert.True(row.GetProperty("inStock").GetBoolean()));

        (await _owner.PostAsync($"/variants/{variantIds[small]}/stock-adjust",
            new { change = -6, reason = "Correction", note = (string?)null })).Ok();
        (await _owner.PostAsync($"/variants/{variantIds[medium]}/stock-adjust",
            new { change = -5, reason = "Correction", note = (string?)null })).Ok();

        var detail = (await DetailVariantsAsync()).ToDictionary(Id);
        Assert.Equal("low", detail[variantIds[small]].GetProperty("stock").GetString());
        Assert.Equal(2, detail[variantIds[small]].GetProperty("lowStockCount").GetInt32());
        Assert.Equal("out", detail[variantIds[medium]].GetProperty("stock").GetString());
        Assert.False(detail[variantIds[medium]].TryGetProperty("lowStockCount", out _));

        var availability = (await AvailabilityAsync(id)).GetProperty("variants").EnumerateArray().ToDictionary(Id);
        Assert.True(availability[variantIds[small]].GetProperty("inStock").GetBoolean());
        Assert.Equal(2, availability[variantIds[small]].GetProperty("lowStockCount").GetInt32());
        Assert.False(availability[variantIds[medium]].GetProperty("inStock").GetBoolean());
        Assert.False(availability[variantIds[medium]].TryGetProperty("lowStockCount", out _));

        async Task<JsonElement.ArrayEnumerator> DetailVariantsAsync() =>
            (await _api.ReadPublicAsync($"/products/by-slug/{slug}?lang=ar"))
                .GetProperty("product").GetProperty("variants").EnumerateArray();
    }

    [Fact]
    public async Task A_draft_a_hidden_product_and_an_unknown_product_are_not_found()
    {
        var draft = await _catalog.CreateAsync();
        var published = await _catalog.PublishedAsync(_catalog.Body("Second dress"));
        Assert.Equal((HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND"),
            await _api.ReadPublicFailureAsync($"/products/{Id(draft)}/variants/availability"));
        Assert.Equal((HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND"),
            await _api.ReadPublicFailureAsync("/products/2147483647/variants/availability"));
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"),
            await _api.ReadPublicFailureAsync("/products/0/variants/availability"));

        await AvailabilityAsync(Id(published));
        (await _owner.PostAsync($"/products/{Id(published)}/archive")).Ok();
        Assert.Equal((HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND"),
            await _api.ReadPublicFailureAsync($"/products/{Id(published)}/variants/availability"));
    }

    private async Task<JsonElement> AvailabilityAsync(int id, string language = "ar") =>
        await _api.ReadPublicAsync($"/products/{id}/variants/availability?lang={language}");

    private static JsonElement Choice(JsonElement answer) => Assert.Single(answer.GetProperty("variants").EnumerateArray());
}
