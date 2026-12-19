using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Catalog;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T025: the colour × size matrix and its stock (US2: FR-005, FR-009, FR-012, SC-004).</summary>
public sealed class VariantMatrixTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;
    private int[] _colors = [];
    private int[] _sizes = [];

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
        _colors = [await _catalog.LookupAsync("colors", 0), await _catalog.LookupAsync("colors", 1)];
        _sizes = [await _catalog.LookupAsync("sizes", 1), await _catalog.LookupAsync("sizes", 2), await _catalog.LookupAsync("sizes", 3)];
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Two_colours_and_three_sizes_give_six_variants_with_their_stock()
    {
        var product = await _catalog.CreateAsync();

        var saved = await SaveAsync(product, _colors, _sizes, (color, size) => color == _colors[0] && size == _sizes[0] ? 0 : 3);

        var variants = Variants(saved);
        Assert.Equal(6, variants.Count);
        Assert.All(variants, variant => Assert.StartsWith($"DK-{Id(product)}-", variant.GetProperty("sku").GetString(), StringComparison.Ordinal));
        Assert.Equal(6, variants.Select(variant => variant.GetProperty("sku").GetString()).Distinct().Count());
        // 0 is out of stock, and still a variant she offers.
        var empty = Assert.Single(variants, variant => variant.GetProperty("stockQuantity").GetInt32() == 0);
        Assert.True(empty.GetProperty("isActive").GetBoolean());
        await AssertStockIsTheSumOfMovementsAsync(Id(product));
    }

    [Fact]
    public async Task A_product_without_options_keeps_one_default_variant()
    {
        var product = await _catalog.CreateAsync();

        var saved = await SaveAsync(product, [], [], (_, _) => 4);

        var variant = Assert.Single(Variants(saved));
        Assert.Equal(JsonValueKind.Null, variant.GetProperty("colorId").ValueKind);
        Assert.Equal(4, variant.GetProperty("stockQuantity").GetInt32());
        Assert.Equal(Id(Variants(product)[0]), Id(variant));
    }

    [Fact]
    public async Task A_removed_variant_with_stock_is_kept_off_with_its_history()
    {
        var product = await _catalog.CreateAsync();
        var first = await SaveAsync(product, [_colors[0]], [_sizes[0], _sizes[1]], (_, _) => 5);
        var withStock = Id(Variants(first).Single(variant => variant.GetProperty("sizeId").GetInt32() == _sizes[1]));

        var second = await SaveAsync(first, [_colors[0]], [_sizes[0]], (_, _) => 5);

        Assert.Single(Variants(second));
        var kept = await _api.WithDbAsync(db => db.ProductVariants.AsNoTracking().SingleAsync(variant => variant.Id == withStock));
        Assert.Equal((false, true, 0), (kept.IsActive, kept.IsRetired, kept.StockQuantity));
        await AssertStockIsTheSumOfMovementsAsync(Id(product));

        // Chosen again, it comes back with the same id and SKU.
        var third = await SaveAsync(second, [_colors[0]], [_sizes[0], _sizes[1]], (_, _) => 1);
        Assert.Contains(Variants(third), variant => Id(variant) == withStock && variant.GetProperty("isActive").GetBoolean());
        await AssertStockIsTheSumOfMovementsAsync(Id(product));
    }

    [Fact]
    public async Task A_removed_variant_that_never_had_stock_goes()
    {
        var product = await _catalog.CreateAsync();
        var first = await SaveAsync(product, [_colors[0]], [], (_, _) => 0);
        var never = Id(Variants(first)[0]);

        await SaveAsync(first, [_colors[1]], [], (_, _) => 0);

        Assert.False(await _api.WithDbAsync(db => db.ProductVariants.AnyAsync(variant => variant.Id == never)));
    }

    [Fact]
    public async Task A_save_from_an_old_version_changes_nothing()
    {
        var product = await _catalog.CreateAsync();
        await SaveAsync(product, [], [], (_, _) => 2);

        (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [], [], [new(null, null, 9)])))
            .Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");

        Assert.Equal(2, Variants((await _owner.GetAsync($"/products/{Id(product)}")).Ok().Json)[0].GetProperty("stockQuantity").GetInt32());
    }

    [Fact]
    public async Task Rows_that_do_not_match_the_choice_and_negative_stock_are_refused()
    {
        var product = await _catalog.CreateAsync();

        (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [_colors[0]], [_sizes[0]], [new(_colors[0], null, 1)])))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [], [], [new(null, null, -1)])))
            .Refused(HttpStatusCode.BadRequest, "STOCK_NEGATIVE");
        (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [999], [], [new(999, null, 1)])))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    private async Task<JsonElement> SaveAsync(JsonElement product, int[] colors, int[] sizes, Func<int?, int?, int> stock)
    {
        IEnumerable<int?> colorRows = colors.Length == 0 ? [null] : colors.Select(id => (int?)id);
        IEnumerable<int?> sizeRows = sizes.Length == 0 ? [null] : sizes.Select(id => (int?)id);
        var rows = colorRows.SelectMany(color => sizeRows.Select(size => new VariantRowBody(color, size, stock(color, size)))).ToList();
        return (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), colors, sizes, rows))).Ok().Json;
    }

    /// <summary>SC-004: no stock appears or disappears without a movement.</summary>
    private async Task AssertStockIsTheSumOfMovementsAsync(int productId)
    {
        var rows = await _api.WithDbAsync(db => db.ProductVariants.AsNoTracking()
            .Where(variant => variant.ProductId == productId)
            .Select(variant => new
            {
                variant.StockQuantity,
                Moved = db.StockMovements.Where(movement => movement.VariantId == variant.Id).Sum(movement => (int?)movement.Change) ?? 0,
                Reasons = db.StockMovements.Where(movement => movement.VariantId == variant.Id).Select(movement => movement.Reason).ToList(),
            })
            .ToListAsync());
        Assert.All(rows, row =>
        {
            Assert.Equal(row.StockQuantity, row.Moved);
            Assert.All(row.Reasons, reason => Assert.Equal(StockReason.Correction, reason));
        });
    }

    private static List<JsonElement> Variants(JsonElement product) => [.. product.GetProperty("variants").EnumerateArray()];
}
