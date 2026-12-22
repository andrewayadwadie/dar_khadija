using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Shopping;

/// <summary>T038: what the bag says has changed, and until when (009, US3, FR-004).</summary>
public sealed class CartNoticesTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;
    private Shopper _shopper = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
        _shopper = new Shopper(_api);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Reading_twice_says_the_same_and_writes_nothing()
    {
        var (_, variant) = await ChangedLineAsync();
        var kept = await Shopper.Redis(_api).HashGetAsync(_shopper.CartKey, variant);

        for (var time = 0; time < 2; time++)
        {
            var bag = (await _shopper.BagAsync()).Ok().Json;
            var line = Assert.Single(bag.GetProperty("lines").EnumerateArray());
            Assert.Equal(["PRICE_CHANGED", "QUANTITY_REDUCED"], Warnings(line));
            Assert.Equal((1100m, 1200m, 7, 9), (
                line.GetProperty("unitPrice").GetDecimal(), line.GetProperty("previousUnitPrice").GetDecimal(),
                line.GetProperty("quantity").GetInt32(), line.GetProperty("previousQuantity").GetInt32()));
            Assert.Equal((7, 7700m), (bag.GetProperty("itemsCount").GetInt32(), bag.GetProperty("subtotal").GetDecimal()));
        }

        Assert.Equal(kept, await Shopper.Redis(_api).HashGetAsync(_shopper.CartKey, variant));
        Assert.Equal([(variant, 9)], await _shopper.CartAsync());
    }

    [Fact]
    public async Task Once_seen_the_price_and_quantity_notices_end_and_the_smaller_quantity_stays()
    {
        var (_, variant) = await ChangedLineAsync();

        var seen = await _shopper.SeenAsync((variant, 1100, 7));

        Assert.Equal((HttpStatusCode.NoContent, "no-store"), (seen.Status, seen.CacheControl));
        var line = await LineAsync(variant);
        Assert.Empty(Warnings(line));
        Assert.Equal(JsonValueKind.Null, line.GetProperty("previousUnitPrice").ValueKind);
        Assert.Equal(JsonValueKind.Null, line.GetProperty("previousQuantity").ValueKind);
        Assert.Equal([(variant, 7)], await _shopper.CartAsync());

        // More stock later does not bring back what she has already been told is gone.
        await _catalog.AdjustStockAsync(variant, 20);
        Assert.Equal(7, (await LineAsync(variant)).GetProperty("quantity").GetInt32());
    }

    [Fact]
    public async Task A_line_that_changed_again_after_it_was_shown_keeps_its_notices()
    {
        var (dress, priced) = await ChangedLineAsync("Priced dress");
        var (_, stocked) = await ChangedLineAsync("Stocked dress");
        await SetPriceAsync(dress, 1000);
        await _catalog.AdjustStockAsync(stocked, -2);

        (await _shopper.SeenAsync((priced, 1100, 7), (stocked, 1100, 7))).Ok();

        var first = await LineAsync(priced);
        Assert.Equal(["PRICE_CHANGED", "QUANTITY_REDUCED"], Warnings(first));
        Assert.Equal((1000m, 1200m), (first.GetProperty("unitPrice").GetDecimal(), first.GetProperty("previousUnitPrice").GetDecimal()));
        var second = await LineAsync(stocked);
        Assert.Equal(["PRICE_CHANGED", "QUANTITY_REDUCED"], Warnings(second));
        Assert.Equal((5, 9), (second.GetProperty("quantity").GetInt32(), second.GetProperty("previousQuantity").GetInt32()));
    }

    [Fact]
    public async Task An_add_from_a_card_does_not_end_a_notice()
    {
        var (product, variant) = await _catalog.StockedAsync(40);
        (await _shopper.AddAsync(variant)).Ok();
        await SetPriceAsync(product, 1100);

        (await _shopper.AddAsync(variant)).Ok();

        var line = await LineAsync(variant);
        Assert.Equal(["PRICE_CHANGED"], Warnings(line));
        Assert.Equal(1200m, line.GetProperty("previousUnitPrice").GetDecimal());
    }

    [Fact]
    public async Task Changing_a_line_ends_its_own_notices_only()
    {
        var (_, changed) = await ChangedLineAsync("Changed dress");
        var (_, other) = await ChangedLineAsync("Other dress");

        var bag = (await _shopper.ChangeAsync(changed, 6, 1100)).Ok().Json;

        Assert.Empty(Warnings(Line(bag, changed)));
        Assert.Equal(["PRICE_CHANGED", "QUANTITY_REDUCED"], Warnings(Line(bag, other)));
    }

    /// <summary>The bag was open at 1,200 when the price changed, so she learns of it from the answer.</summary>
    [Fact]
    public async Task Changing_a_line_still_says_a_price_she_was_not_shown()
    {
        var (product, variant) = await _catalog.StockedAsync(40);
        (await _shopper.AddAsync(variant)).Ok();
        await SetPriceAsync(product, 1100);

        foreach (var shown in new decimal?[] { 1200, null })
        {
            var line = Line((await _shopper.ChangeAsync(variant, 2, shown)).Ok().Json, variant);
            Assert.Equal(["PRICE_CHANGED"], Warnings(line));
            Assert.Equal((1100m, 1200m), (line.GetProperty("unitPrice").GetDecimal(), line.GetProperty("previousUnitPrice").GetDecimal()));
        }
    }

    [Fact]
    public async Task Sold_out_and_unavailable_stay_after_she_has_seen_them()
    {
        var (archived, first) = await _catalog.StockedAsync(7, "Archived dress");
        var (_, soldOut) = await _catalog.StockedAsync(7, "Sold out dress");
        (await _shopper.AddAsync(first, 2)).Ok();
        (await _shopper.AddAsync(soldOut, 3)).Ok();
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();
        await _catalog.AdjustStockAsync(soldOut, -7);

        (await _shopper.SeenAsync((first, 1200, 2), (soldOut, 1200, 3))).Ok();

        var bag = (await _shopper.BagAsync()).Ok().Json;
        Assert.Equal(["UNAVAILABLE"], Warnings(Line(bag, first)));
        Assert.Equal(["OUT_OF_STOCK"], Warnings(Line(bag, soldOut)));
        Assert.Equal((5, 0m), (bag.GetProperty("itemsCount").GetInt32(), bag.GetProperty("subtotal").GetDecimal()));
        Assert.Equal([(first, 2), (soldOut, 3)], (await _shopper.CartAsync()).OrderBy(line => line.VariantId));
    }

    [Fact]
    public async Task Choices_that_were_taken_out_are_unavailable()
    {
        var (_, onSale, off, retired) = await _catalog.MixedAsync();
        (await _shopper.AddAsync(onSale)).Ok();

        // She put them in her bag while they were on sale.
        foreach (var gone in new[] { off, retired })
        {
            await Shopper.Redis(_api).HashSetAsync(
                _shopper.CartKey, gone, await Shopper.Redis(_api).HashGetAsync(_shopper.CartKey, onSale));
        }

        var bag = (await _shopper.BagAsync()).Ok().Json;

        Assert.Empty(Warnings(Line(bag, onSale)));
        Assert.Equal(["UNAVAILABLE"], Warnings(Line(bag, off)));
        Assert.Equal(["UNAVAILABLE"], Warnings(Line(bag, retired)));
        Assert.Equal((3, 1200m), (bag.GetProperty("itemsCount").GetInt32(), bag.GetProperty("subtotal").GetDecimal()));
    }

    [Fact]
    public async Task A_line_of_a_deleted_category_is_unavailable()
    {
        var (_, variant) = await _catalog.StockedAsync(7);
        (await _shopper.AddAsync(variant)).Ok();
        await _api.SaveAsync(async db =>
        {
            await db.Database.ExecuteSqlAsync($"UPDATE Categories SET IsDeleted = 1", TestContext.Current.CancellationToken);
            return 0;
        });

        Assert.Equal(["UNAVAILABLE"], Warnings(await LineAsync(variant)));
    }

    [Fact]
    public async Task A_line_comes_back_when_its_product_is_shown_again()
    {
        var (product, variant) = await _catalog.StockedAsync(7);
        (await _shopper.AddAsync(variant, 2)).Ok();
        (await _owner.PostAsync($"/products/{product}/archive")).Ok();
        Assert.Equal(["UNAVAILABLE"], Warnings(await LineAsync(variant)));

        (await _owner.PostAsync($"/products/{product}/publish")).Ok();

        var line = await LineAsync(variant);
        Assert.Empty(Warnings(line));
        Assert.Equal((true, 2400m), (line.GetProperty("available").GetBoolean(), line.GetProperty("lineTotal").GetDecimal()));
    }

    [Fact]
    public async Task Without_a_bag_nothing_is_made()
    {
        Assert.Equal(HttpStatusCode.NoContent, (await _shopper.SeenAsync((1, 1200, 1))).Status);
        Assert.Null(_shopper.GuestId);

        var invented = new Shopper(_api) { GuestId = Guid.NewGuid().ToString("N") };
        Assert.Equal(HttpStatusCode.NoContent, (await invented.SeenAsync((1, 1200, 1))).Status);
        Assert.False(await Shopper.Redis(_api).KeyExistsAsync(invented.CartKey));
    }

    [Fact]
    public async Task Malformed_calls_are_validation_failures()
    {
        (await _shopper.SeenAsync((0, 1200, 1))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.SeenAsync((1, -1, 1))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.SeenAsync((1, 1200, 0))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.SeenAsync([.. Enumerable.Range(1, 31).Select(id => (id, 1200m, 1))])).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.SendAsync(HttpMethod.Post, "/cart/seen", new { })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    /// <summary>She put nine in the bag at 1,200; now seven are left at 1,100.</summary>
    private async Task<(int Product, int Variant)> ChangedLineAsync(string nameEn = "Changed dress")
    {
        var (product, variant) = await _catalog.StockedAsync(20, nameEn);
        (await _shopper.AddAsync(variant, 9)).Ok();
        await SetPriceAsync(product, 1100);
        await _catalog.AdjustStockAsync(variant, -13);
        return (product, variant);
    }

    private Task<int> SetPriceAsync(int product, decimal price) => _api.SaveAsync(db =>
        db.Database.ExecuteSqlAsync($"UPDATE Products SET Price = {price} WHERE Id = {product}", TestContext.Current.CancellationToken));

    private async Task<JsonElement> LineAsync(int variant) => Line((await _shopper.BagAsync()).Ok().Json, variant);

    private static JsonElement Line(JsonElement bag, int variant) => Assert.Single(
        bag.GetProperty("lines").EnumerateArray(), line => line.GetProperty("variantId").GetInt32() == variant);

    private static string[] Warnings(JsonElement line) =>
        [.. line.GetProperty("warnings").EnumerateArray().Select(warning => warning.GetString()!)];
}
