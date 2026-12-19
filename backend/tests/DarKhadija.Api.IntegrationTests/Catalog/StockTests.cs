using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T053: stock adjustments, history and the low-stock list (US5: FR-009, FR-010, SC-004).</summary>
public sealed class StockTests(Backing backing) : IAsyncLifetime
{
    private readonly StorefrontSpy _storefront = new();

    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: _storefront.Use);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task An_adjustment_changes_the_stock_adds_a_line_with_her_name_and_clears_the_product()
    {
        var product = await _catalog.CreateAsync();
        var variant = DefaultVariant(product);
        _storefront.Clear();

        var adjusted = (await AdjustAsync(variant, 6, "Restock", "  New delivery ")).Ok().Json;

        Assert.Equal(6, adjusted.GetProperty("stockQuantity").GetInt32());
        Assert.Equal(Id(product), adjusted.GetProperty("productId").GetInt32());
        var line = adjusted.GetProperty("movement");
        Assert.Equal((6, 6, "Restock", "New delivery"), (line.GetProperty("change").GetInt32(), line.GetProperty("quantityAfter").GetInt32(), line.GetProperty("reason").GetString(), line.GetProperty("note").GetString()));
        Assert.Equal($"Name of {AdminApi.OwnerEmail}", line.GetProperty("adminName").GetString());
        Assert.Contains($"product:{Id(product)}", _storefront.Tags);
        Assert.Contains("catalog", _storefront.Tags);

        var history = Items((await _owner.GetAsync($"/variants/{variant}/stock-history")).Ok().Json);
        Assert.Equal($"Name of {AdminApi.OwnerEmail}", Assert.Single(history).GetProperty("adminName").GetString());
        var stock = (await _owner.GetAsync($"/products/{Id(product)}")).Ok().Json.GetProperty("variants")[0].GetProperty("stockQuantity").GetInt32();
        Assert.Equal(6, stock);
    }

    [Fact]
    public async Task Stock_never_goes_below_zero_and_orders_have_their_own_reasons()
    {
        var variant = DefaultVariant(await _catalog.CreateAsync());
        await AdjustAsync(variant, 2, "Restock");
        _storefront.Clear();

        (await AdjustAsync(variant, -3, "Damage")).Refused(HttpStatusCode.BadRequest, "STOCK_NEGATIVE");
        (await AdjustAsync(variant, 0, "Correction")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await AdjustAsync(variant, -1, "Order")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await AdjustAsync(999_999, 1, "Restock")).Refused(HttpStatusCode.NotFound, "VARIANT_NOT_FOUND");

        Assert.Empty(_storefront.Tags);
        Assert.Equal(1, Total((await _owner.GetAsync($"/variants/{variant}/stock-history")).Ok().Json));
    }

    [Fact]
    public async Task Adjustments_made_at_the_same_time_are_all_counted()
    {
        var product = await _catalog.CreateAsync();
        var variant = DefaultVariant(product);

        var answers = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => AdjustAsync(variant, 1, "Restock")));

        Assert.All(answers, answer => answer.Ok());
        Assert.Equal(8, await StockAsync(variant));
        Assert.Equal(
            Enumerable.Range(1, 8).Reverse(),
            Items((await _owner.GetAsync($"/variants/{variant}/stock-history?pageSize=20")).Ok().Json).Select(line => line.GetProperty("quantityAfter").GetInt32()));
    }

    [Fact]
    public async Task The_history_lists_every_movement_newest_first_a_page_at_a_time()
    {
        var variant = DefaultVariant(await _catalog.CreateAsync());
        await AdjustAsync(variant, 5, "Restock");
        await AdjustAsync(variant, -2, "Damage", "Torn seam");
        await AdjustAsync(variant, 1, "Return");

        var first = (await _owner.GetAsync($"/variants/{variant}/stock-history?page=1&pageSize=2")).Ok().Json;
        var second = (await _owner.GetAsync($"/variants/{variant}/stock-history?page=2&pageSize=2")).Ok().Json;

        Assert.Equal(3, Total(first));
        Assert.Equal([1, -2], Items(first).Select(line => line.GetProperty("change").GetInt32()));
        Assert.Equal([5], Items(second).Select(line => line.GetProperty("change").GetInt32()));
        Assert.Equal("Torn seam", Items(first)[1].GetProperty("note").GetString());
        (await _owner.GetAsync("/variants/999999/stock-history")).Refused(HttpStatusCode.NotFound, "VARIANT_NOT_FOUND");
        (await _owner.GetAsync($"/variants/{variant}/stock-history?pageSize=101")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task The_low_stock_list_uses_the_shop_threshold_includes_zero_and_is_paged()
    {
        await SetThresholdAsync(3);
        var empty = await WithStockAsync("Empty", 0);
        var two = await WithStockAsync("Two", 2);
        await WithStockAsync("Three", 3);
        var archived = await WithStockAsync("Archived", 0);
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();
        var off = await _catalog.CreateAsync(_catalog.Body("Off"));
        (await _owner.PutAsync($"/products/{Id(off)}/variants", new VariantsBody(Version(off), [], [], [new(null, null, 0, IsActive: false)]))).Ok();

        var first = (await _owner.GetAsync("/stock/low?page=1&pageSize=1")).Ok().Json;
        var second = (await _owner.GetAsync("/stock/low?page=2&pageSize=1")).Ok().Json;

        Assert.Equal(2, Total(first));
        Assert.Equal(empty, Items(first)[0].GetProperty("productId").GetInt32());
        Assert.Equal(0, Items(first)[0].GetProperty("stockQuantity").GetInt32());
        Assert.Equal(two, Items(second)[0].GetProperty("productId").GetInt32());

        await SetThresholdAsync(4, version: 2);
        Assert.Equal(3, Total((await _owner.GetAsync("/stock/low")).Ok().Json));
    }

    [Fact]
    public async Task After_matrix_saves_and_adjustments_every_stock_is_the_sum_of_its_movements()
    {
        var colors = new[] { await _catalog.LookupAsync("colors", 0), await _catalog.LookupAsync("colors", 1) };
        var sizes = new[] { await _catalog.LookupAsync("sizes", 1), await _catalog.LookupAsync("sizes", 2) };
        var product = await _catalog.CreateAsync();
        var id = Id(product);
        var random = new Random(4004);

        for (var step = 0; step < 24; step++)
        {
            var current = (await _owner.GetAsync($"/products/{id}")).Ok().Json;
            if (step % 3 == 0)
            {
                var rows = colors.SelectMany(color => sizes.Select(size => new VariantRowBody(color, size, random.Next(0, 9)))).ToList();
                (await _owner.PutAsync($"/products/{id}/variants", new VariantsBody(Version(current), colors, sizes, rows))).Ok();
                continue;
            }

            var variants = current.GetProperty("variants").EnumerateArray().ToList();
            var variant = variants[random.Next(variants.Count)];
            var change = random.Next(-4, 6);
            var answer = await AdjustAsync(Id(variant), change == 0 ? 1 : change, change > 0 ? "Restock" : "Damage");
            Assert.True(answer.Status is HttpStatusCode.OK || answer.Code == "STOCK_NEGATIVE", answer.Body);
        }

        var rowsAfter = await _api.WithDbAsync(db => db.ProductVariants.AsNoTracking()
            .Where(variant => variant.ProductId == id)
            .Select(variant => new
            {
                variant.StockQuantity,
                Moved = db.StockMovements.Where(movement => movement.VariantId == variant.Id).Sum(movement => (int?)movement.Change) ?? 0,
            })
            .ToListAsync());
        Assert.NotEmpty(rowsAfter);
        Assert.All(rowsAfter, row => Assert.Equal(row.StockQuantity, row.Moved));
    }

    private Task<Answer> AdjustAsync(int variantId, int change, string reason, string? note = null) =>
        _owner.PostAsync($"/variants/{variantId}/stock-adjust", new { change, reason, note });

    private Task<int> StockAsync(int variantId) => _api.WithDbAsync(db => db.ProductVariants.AsNoTracking()
        .Where(variant => variant.Id == variantId).Select(variant => variant.StockQuantity).SingleAsync());

    private async Task<int> WithStockAsync(string name, int stock)
    {
        var product = await _catalog.CreateAsync(_catalog.Body(name) with { Slug = name.ToLowerInvariant() });
        (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [], [], [new(null, null, stock)]))).Ok();
        return Id(product);
    }

    private async Task SetThresholdAsync(int threshold, int version = 1)
    {
        var ids = (await _owner.GetAsync("/governorates")).Ok().Json.EnumerateArray().Select(row => row.GetProperty("id").GetInt32());
        (await _owner.PutAsync("/settings/shipping", new ShippingBody(LowStockThreshold: threshold, Version: version)
        {
            Governorates = [.. ids.Select(governorate => new GovernorateBody(governorate))],
        })).Ok();
    }

    private static int DefaultVariant(JsonElement product) => Id(product.GetProperty("variants")[0]);

    private static List<JsonElement> Items(JsonElement page) => [.. page.GetProperty("items").EnumerateArray()];

    private static int Total(JsonElement page) => page.GetProperty("total").GetInt32();
}
