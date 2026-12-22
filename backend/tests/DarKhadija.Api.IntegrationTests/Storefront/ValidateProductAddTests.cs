using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Catalog;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

/// <summary>T063: the server approves each bag line before the browser saves it (007, FR-002a).</summary>
public sealed class ValidateProductAddTests(Backing backing) : IAsyncLifetime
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
    public async Task Approves_a_total_within_stock_and_refuses_a_cumulative_line_beyond_it()
    {
        var (product, variant) = await StockedAsync(6);

        var approved = await ValidateAsync(product, variant, 4);
        Assert.Equal(HttpStatusCode.NoContent, approved.Status);
        Assert.Equal("no-store", approved.CacheControl);
        Assert.Equal("", approved.Body);
        Assert.Equal(HttpStatusCode.NoContent, (await ValidateAsync(product, variant, 6)).Status);

        // 4 already in the line and 3 more: 7 is under the display cap of 10 but above the stock of 6.
        var refused = await ValidateAsync(product, variant, 7);
        Assert.Equal((HttpStatusCode.Conflict, "OUT_OF_STOCK"), (refused.Status, refused.Code));
        Assert.Equal("no-store", refused.CacheControl);
        AssertNoQuantity(refused);
    }

    [Fact]
    public async Task Stops_at_the_low_stock_count_and_at_ten_for_plenty_of_stock()
    {
        var (low, lowVariant) = await StockedAsync(3, "Low dress");
        var (plenty, plentyVariant) = await StockedAsync(40, "Plenty dress");

        Assert.Equal(HttpStatusCode.NoContent, (await ValidateAsync(low, lowVariant, 3)).Status);
        Assert.Equal(HttpStatusCode.Conflict, (await ValidateAsync(low, lowVariant, 4)).Status);
        Assert.Equal(HttpStatusCode.NoContent, (await ValidateAsync(plenty, plentyVariant, 10)).Status);
        var refused = await ValidateAsync(plenty, plentyVariant, 11);
        Assert.Equal((HttpStatusCode.Conflict, "OUT_OF_STOCK"), (refused.Status, refused.Code));
        AssertNoQuantity(refused);
    }

    [Fact]
    public async Task Follows_the_threshold_at_equality_and_above_ten()
    {
        var (atThreshold, atVariant) = await StockedAsync(5, "Five dress");
        var (fifteen, fifteenVariant) = await StockedAsync(15, "Fifteen dress");

        Assert.Equal(HttpStatusCode.NoContent, (await ValidateAsync(atThreshold, atVariant, 5)).Status);
        Assert.Equal(HttpStatusCode.Conflict, (await ValidateAsync(atThreshold, atVariant, 6)).Status);
        Assert.Equal(HttpStatusCode.Conflict, (await ValidateAsync(fifteen, fifteenVariant, 11)).Status);

        await SetThresholdAsync(20);
        Assert.Equal(HttpStatusCode.NoContent, (await ValidateAsync(fifteen, fifteenVariant, 15)).Status);
        Assert.Equal(HttpStatusCode.Conflict, (await ValidateAsync(fifteen, fifteenVariant, 16)).Status);
    }

    [Fact]
    public async Task Reads_current_stock_even_when_the_display_answer_is_cached()
    {
        var (product, variant) = await StockedAsync(6);
        var cached = await _api.ReadPublicAsync($"/products/{product}/variants/availability");
        Assert.True(cached.GetProperty("variants")[0].GetProperty("inStock").GetBoolean());

        // Straight to the database, so nothing clears the cached display answer.
        await _api.SaveAsync(async db =>
        {
            var row = await db.ProductVariants.SingleAsync(row => row.Id == variant, TestContext.Current.CancellationToken);
            row.AdjustStock(-5, StockReason.Correction, null);
            return await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        });

        var stale = await _api.ReadPublicAsync($"/products/{product}/variants/availability");
        Assert.True(stale.GetProperty("variants")[0].GetProperty("inStock").GetBoolean());
        Assert.Equal(HttpStatusCode.Conflict, (await ValidateAsync(product, variant, 2)).Status);
        Assert.Equal(HttpStatusCode.NoContent, (await ValidateAsync(product, variant, 1)).Status);
    }

    [Fact]
    public async Task Refuses_disabled_retired_unrelated_and_sold_out_variants()
    {
        var product = await _catalog.CreateWithPictureAsync();
        var id = Id(product);
        var color = await _catalog.LookupAsync("colors");
        var small = await _catalog.LookupAsync("sizes");
        var medium = await _catalog.LookupAsync("sizes", 1);
        var large = await _catalog.LookupAsync("sizes", 2);
        var first = (await _owner.PutAsync($"/products/{id}/variants", new VariantsBody(
            Version(product), [color], [small, medium, large],
            [new(color, small, 8), new(color, medium, 8, IsActive: false), new(color, large, 8)]))).Ok().Json;
        var variants = first.GetProperty("variants").EnumerateArray().ToList();
        int VariantFor(int size) => Id(variants.Single(row => row.GetProperty("sizeId").GetInt32() == size));
        var retired = VariantFor(large);
        (await _owner.PutAsync($"/products/{id}/variants", new VariantsBody(
            Version(first), [color], [small, medium],
            [new(color, small, 0), new(color, medium, 8, IsActive: false)]))).Ok();
        (await _owner.PostAsync($"/products/{id}/publish")).Ok();
        var (other, otherVariant) = await StockedAsync(8, "Other dress");

        foreach (var variant in new[] { VariantFor(small), VariantFor(medium), retired, otherVariant, int.MaxValue })
        {
            var refused = await ValidateAsync(id, variant, 1);
            Assert.Equal((HttpStatusCode.Conflict, "OUT_OF_STOCK"), (refused.Status, refused.Code));
        }

        Assert.Equal(HttpStatusCode.NoContent, (await ValidateAsync(other, otherVariant, 1)).Status);
    }

    [Fact]
    public async Task Hidden_and_unknown_products_are_not_found()
    {
        var draft = await _catalog.CreateAsync();
        var draftVariant = Id(draft.GetProperty("variants")[0]);
        var (archived, archivedVariant) = await StockedAsync(4, "Archived dress");
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();

        Assert.Equal((HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND"), Failure(await ValidateAsync(Id(draft), draftVariant, 1)));
        Assert.Equal((HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND"), Failure(await ValidateAsync(archived, archivedVariant, 1)));
        Assert.Equal((HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND"), Failure(await ValidateAsync(int.MaxValue, 1, 1)));
    }

    [Fact]
    public async Task Malformed_requests_are_validation_failures()
    {
        var (product, variant) = await StockedAsync(4);

        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), Failure(await ValidateAsync(product, variant, 0)));
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), Failure(await ValidateAsync(product, variant, -2)));
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), Failure(await ValidateAsync(product, 0, 1)));
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), Failure(await ValidateAsync(0, variant, 1)));
        Assert.Equal(HttpStatusCode.BadRequest, (await PostAsync(product, new { variantId = variant })).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await PostAsync(product, new { variantId = "one", lineQuantity = 1 })).Status);
    }

    private async Task<(int Product, int Variant)> StockedAsync(int stock, string name = "Evening dress")
    {
        var product = await _catalog.PublishedAsync(_catalog.Body(name));
        var variant = Id(product.GetProperty("variants")[0]);
        if (stock > 0)
        {
            (await _owner.PostAsync($"/variants/{variant}/stock-adjust", new { change = stock, reason = "Restock", note = (string?)null })).Ok();
        }

        return (Id(product), variant);
    }

    private async Task SetThresholdAsync(int threshold)
    {
        var governorates = (await _owner.GetAsync("/governorates")).Ok().Json.EnumerateArray();
        (await _owner.PutAsync("/settings/shipping", new ShippingBody(LowStockThreshold: threshold)
        {
            Governorates = [.. governorates.Select(row => new GovernorateBody(Id(row)))],
        })).Ok();
    }

    private Task<Reply> ValidateAsync(int product, int variant, int lineQuantity) =>
        PostAsync(product, new { variantId = variant, lineQuantity });

    private async Task<Reply> PostAsync(int product, object body)
    {
        using var client = _api.CreateShopperClient();
        using var response = await client.PostAsJsonAsync(
            new Uri($"/api/v1/products/{product}/variants/validate-add", UriKind.Relative), body, TestContext.Current.CancellationToken);
        var text = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        var code = text.Length > 0 && JsonSerializer.Deserialize<JsonElement>(text).TryGetProperty("code", out var value)
            ? value.GetString()
            : null;
        return new Reply(response.StatusCode, code, text, response.Headers.CacheControl?.ToString());
    }

    private static (HttpStatusCode, string?) Failure(Reply reply) => (reply.Status, reply.Code);

    private static void AssertNoQuantity(Reply reply)
    {
        var problem = JsonSerializer.Deserialize<JsonElement>(reply.Body);
        Assert.All(problem.EnumerateObject(), field =>
            Assert.True(field.Name is "type" or "title" or "status" or "detail" or "code" or "traceId" or "instance", field.Name));
        Assert.DoesNotMatch(@"\d", problem.TryGetProperty("detail", out var detail) ? detail.GetString() ?? "" : "");
    }

    private sealed record Reply(HttpStatusCode Status, string? Code, string Body, string? CacheControl);
}
