using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Shopping;

/// <summary>T021: the bag she sees, and changing it (009, US1).</summary>
public sealed class CartReadTests(Backing backing) : IAsyncLifetime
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
    public async Task Lines_are_described_in_the_asked_language_at_the_current_price()
    {
        var (product, variant, _, _) = await _catalog.MixedAsync();
        var (_, plain) = await _catalog.StockedAsync(3, "Plain scarf");
        (await _shopper.AddAsync(variant, 2)).Ok();
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await _shopper.AddAsync(plain)).Ok();
        await _api.SaveAsync(async db =>
        {
            await db.Database.ExecuteSqlAsync(
                $"UPDATE Products SET Price = 1100 WHERE Id = {product}", TestContext.Current.CancellationToken);
            return 0;
        });

        var answer = (await _shopper.BagAsync()).Ok();

        Assert.Equal("no-store", answer.CacheControl);
        Assert.Equal((3, 3400m), (answer.Json.GetProperty("itemsCount").GetInt32(), answer.Json.GetProperty("subtotal").GetDecimal()));
        var lines = answer.Json.GetProperty("lines");
        Assert.Equal([plain, variant], lines.EnumerateArray().Select(VariantId));
        var line = lines[1];
        Assert.Equal(product, line.GetProperty("productId").GetInt32());
        Assert.Equal("Evening dress", line.GetProperty("name").GetString());
        Assert.Equal((1100m, 2, 10, 2200m), Numbers(line));
        Assert.True(line.GetProperty("available").GetBoolean());
        Assert.NotEmpty(line.GetProperty("image").GetProperty("url").GetString()!);
        Assert.NotEmpty(line.GetProperty("size").GetString()!);
        Assert.Equal((1200m, 1, 3, 1200m), Numbers(lines[0]));
        Assert.Equal(JsonValueKind.Null, lines[0].GetProperty("color").ValueKind);
        AssertSaysNothingElse(line);

        var arabic = (await _shopper.BagAsync("ar")).Ok().Json.GetProperty("lines")[1];
        Assert.Equal("فستان سهرة", arabic.GetProperty("name").GetString());
        Assert.NotEqual(line.GetProperty("color").GetString(), arabic.GetProperty("color").GetString());
    }

    [Fact]
    public async Task Her_colours_picture_is_shown()
    {
        var product = await _catalog.CreateWithPictureAsync();
        int[] colors = [await _catalog.LookupAsync("colors"), await _catalog.LookupAsync("colors", 1)];
        var saved = (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(
            Version(product), colors, [], [new(colors[0], null, 8), new(colors[1], null, 8)]))).Ok().Json;
        var pictured = (await _owner.UploadManyAsync(
            $"/products/{Id(product)}/images", ("b.png", Pictures.Png(40, 50), "image/png"))).Ok().Json;
        var second = pictured.GetProperty("images")[1];
        (await _owner.PatchAsync($"/products/{Id(product)}/images/{Id(second)}", new ImageDescriptionBody(null, null, colors[1]))).Ok();
        (await _owner.PostAsync($"/products/{Id(product)}/publish")).Ok();
        foreach (var variant in saved.GetProperty("variants").EnumerateArray())
        {
            (await _shopper.AddAsync(Id(variant))).Ok();
            _api.Clock.Advance(TimeSpan.FromMinutes(1));
        }

        var pictures = (await _shopper.BagAsync()).Ok().Json.GetProperty("lines").EnumerateArray()
            .Select(line => line.GetProperty("image").GetProperty("url").GetString()).ToList();

        Assert.Equal(second.GetProperty("url").GetString(), pictures[0]);
        Assert.Equal(pictured.GetProperty("images")[0].GetProperty("url").GetString(), pictures[1]);
    }

    [Fact]
    public async Task Changing_a_line_sets_its_total_and_answers_with_the_bag()
    {
        var (_, variant) = await _catalog.StockedAsync(40);
        (await _shopper.AddAsync(variant, 2)).Ok();

        var raised = (await _shopper.ChangeAsync(variant, 5)).Ok();
        Assert.Equal("no-store", raised.CacheControl);
        Assert.Equal((1200m, 5, 10, 6000m), Numbers(raised.Json.GetProperty("lines")[0]));
        Assert.Equal(5, raised.Json.GetProperty("itemsCount").GetInt32());

        (await _shopper.ChangeAsync(variant, 1)).Ok();
        Assert.Equal([(variant, 1)], await _shopper.CartAsync());
    }

    [Fact]
    public async Task A_refused_change_names_no_number_and_leaves_the_line()
    {
        var (_, variant) = await _catalog.StockedAsync(7);
        (await _shopper.AddAsync(variant, 2)).Ok();

        var refused = await _shopper.ChangeAsync(variant, 8);

        refused.Refused(HttpStatusCode.Conflict, "OUT_OF_STOCK");
        Assert.DoesNotContain("7", refused.Json.GetProperty("title").GetString(), StringComparison.Ordinal);
        (await _shopper.ChangeAsync(variant, 11)).Refused(HttpStatusCode.Conflict, "CART_LIMIT_QUANTITY");
        (await _shopper.ChangeAsync(variant, 0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal([(variant, 2)], await _shopper.CartAsync());
    }

    [Fact]
    public async Task Only_a_line_in_the_bag_can_be_changed()
    {
        var (_, held) = await _catalog.StockedAsync(7, "Held dress");
        var (_, other) = await _catalog.StockedAsync(7, "Other dress");
        (await _shopper.AddAsync(held)).Ok();

        (await _shopper.ChangeAsync(other, 2)).Refused(HttpStatusCode.NotFound, "CART_LINE_NOT_FOUND");
        Assert.Equal([(held, 1)], await _shopper.CartAsync());
    }

    [Fact]
    public async Task Removing_a_line_can_be_repeated()
    {
        var (_, first) = await _catalog.StockedAsync(7, "First dress");
        var (_, second) = await _catalog.StockedAsync(7, "Second dress");
        (await _shopper.AddAsync(first)).Ok();
        (await _shopper.AddAsync(second, 2)).Ok();

        for (var time = 0; time < 2; time++)
        {
            var bag = (await _shopper.RemoveAsync(first)).Ok();
            Assert.Equal("no-store", bag.CacheControl);
            Assert.Equal([second], bag.Json.GetProperty("lines").EnumerateArray().Select(VariantId));
            Assert.Equal(2, bag.Json.GetProperty("itemsCount").GetInt32());
        }

        Assert.Equal(0, (await _shopper.RemoveAsync(second)).Ok().Json.GetProperty("lines").GetArrayLength());
    }

    [Fact]
    public async Task Without_a_cookie_nothing_makes_a_guest()
    {
        var (_, variant) = await _catalog.StockedAsync(7);

        var bag = (await _shopper.BagAsync()).Ok();
        Assert.Equal((0, 0m), (bag.Json.GetProperty("itemsCount").GetInt32(), bag.Json.GetProperty("subtotal").GetDecimal()));
        (await _shopper.ChangeAsync(variant, 2)).Refused(HttpStatusCode.NotFound, "CART_LINE_NOT_FOUND");
        Assert.Equal(0, (await _shopper.RemoveAsync(variant)).Ok().Json.GetProperty("lines").GetArrayLength());

        Assert.Null(_shopper.GuestId);
    }

    [Fact]
    public async Task What_cannot_be_bought_any_more_stays_until_she_removes_it()
    {
        var (deleted, first) = await _catalog.StockedAsync(7, "Deleted dress");
        var (_, second) = await _catalog.StockedAsync(7, "Sold out dress");
        (await _shopper.AddAsync(first, 2)).Ok();
        (await _shopper.AddAsync(second)).Ok();
        (await _owner.DeleteAsync($"/products/{deleted}")).Ok();
        await _catalog.AdjustStockAsync(second, -7);

        var bag = (await _shopper.BagAsync()).Ok().Json;

        Assert.Equal((3, 0m), (bag.GetProperty("itemsCount").GetInt32(), bag.GetProperty("subtotal").GetDecimal()));
        Assert.Equal(["Deleted dress", "Sold out dress"],
            bag.GetProperty("lines").EnumerateArray().Select(line => line.GetProperty("name").GetString()!).Order());
        Assert.All(bag.GetProperty("lines").EnumerateArray(), line => Assert.False(line.GetProperty("available").GetBoolean()));
        (await _shopper.ChangeAsync(first, 1)).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
        Assert.Equal(1, (await _shopper.RemoveAsync(first)).Ok().Json.GetProperty("itemsCount").GetInt32());
    }

    private static int VariantId(JsonElement line) => line.GetProperty("variantId").GetInt32();

    private static (decimal UnitPrice, int Quantity, int MaxQuantity, decimal LineTotal) Numbers(JsonElement line) => (
        line.GetProperty("unitPrice").GetDecimal(), line.GetProperty("quantity").GetInt32(),
        line.GetProperty("maxQuantity").GetInt32(), line.GetProperty("lineTotal").GetDecimal());

    /// <summary>A new field here has to be looked at: a cost price or a stock number is never public.</summary>
    private static void AssertSaysNothingElse(JsonElement line) => Assert.Equal(
        ["available", "color", "image", "lineTotal", "maxQuantity", "name", "previousQuantity", "previousUnitPrice", "productId", "quantity",
            "size", "slug", "unitPrice", "variantId", "warnings"],
        line.EnumerateObject().Select(field => field.Name).Order(StringComparer.Ordinal));
}
