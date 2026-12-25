using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T028 (013, US1, FR-010, FR-013): a delivered order asks her to rate what she kept.</summary>
public sealed class RateOrderTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    public async ValueTask InitializeAsync() => _shop = await OrderSetup.StartAsync(backing);

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Only_a_delivered_order_asks_and_makes_her_review_verified()
    {
        var (product, variant) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (variant, 1));
        (await buyer.Shopper.RateAsync(product, 5)).Ok();
        var number = await buyer.OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        Assert.Empty(await ToRateAsync(buyer.Shopper, number));

        foreach (var step in new[] { OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped })
        {
            (await desk.MoveAsync(step)).Ok();
            Assert.Empty(await ToRateAsync(buyer.Shopper, number));
            Assert.False(await IsVerifiedAsync(buyer.Shopper, product));
        }

        (await desk.MoveAsync(OrderStatus.Delivered)).Ok();
        Assert.Equal(product, Assert.Single(await ToRateAsync(buyer.Shopper, number)).GetProperty("productId").GetInt32());
        Assert.True(await IsVerifiedAsync(buyer.Shopper, product));

        (await desk.ReturnAsync([(await desk.ItemAsync(_shop, variant), true)])).Ok();
        Assert.Equal("Returned", desk.Status);
        Assert.Empty(await ToRateAsync(buyer.Shopper, number));
        Assert.False(await IsVerifiedAsync(buyer.Shopper, product));
    }

    [Fact]
    public async Task A_cancelled_order_asks_nothing()
    {
        var (_, variant) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (variant, 1));
        var number = await buyer.OrderAsync(_shop);

        var cancelled = (await buyer.Shopper.SendAsync(
            HttpMethod.Post, $"/me/orders/{number}/cancel?lang=en", new { reason = "ChangedMind" })).Ok();

        Assert.Equal(0, cancelled.Json.GetProperty("toRate").GetArrayLength());
        Assert.Empty(await ToRateAsync(buyer.Shopper, number));
    }

    [Fact]
    public async Task Each_product_that_she_kept_is_there_once_while_shoppers_see_it()
    {
        var sizes = await _shop.Catalog.ThirtyOneVariantsAsync(); // All of one dress.
        var (scarf, scarfVariant) = await _shop.Catalog.StockedAsync(8, "Silk scarf");
        var (coat, coatVariant) = await _shop.Catalog.StockedAsync(8, "Wool coat");
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (scarfVariant, 2), (sizes[0], 1), (sizes[1], 1), (coatVariant, 1));
        var number = await buyer.OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        await desk.ReachAsync(OrderStatus.Delivered);

        var order = (await ReadAsync(buyer.Shopper, number)).Ok().Json;
        var asked = order.GetProperty("toRate").EnumerateArray().ToList();
        Assert.Equal(["Evening dress", "Silk scarf", "Wool coat"], asked.Select(NameOf).Order());
        var ofScarf = asked.Single(product => NameOf(product) == "Silk scarf");
        var line = order.GetProperty("items").EnumerateArray().Single(item => NameOf(item) == "Silk scarf");
        Assert.Equal((scarf, "silk-scarf", line.GetProperty("imageUrl").GetString(), JsonValueKind.Null), (
            ofScarf.GetProperty("productId").GetInt32(), ofScarf.GetProperty("slug").GetString(),
            ofScarf.GetProperty("imageUrl").GetString(), ofScarf.GetProperty("rating").ValueKind));
        Assert.NotNull(ofScarf.GetProperty("imageUrl").GetString());
        Assert.All(await ToRateAsync(buyer.Shopper, number, "ar"), product => Assert.Equal("فستان سهرة", NameOf(product)));

        // One size went back and she kept the other one.
        (await desk.ReturnAsync([(await desk.ItemAsync(_shop, sizes[0]), true), (await desk.ItemAsync(_shop, scarfVariant), true)])).Ok();
        Assert.Equal(["Evening dress", "Wool coat"], (await ToRateAsync(buyer.Shopper, number)).Select(NameOf).Order());

        (await _shop.Owner.PostAsync($"/products/{coat}/archive")).Ok();
        Assert.Equal(["Evening dress"], (await ToRateAsync(buyer.Shopper, number)).Select(NameOf));
    }

    [Fact]
    public async Task What_she_rated_already_shows_her_stars()
    {
        var (product, variant) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (variant, 1));
        var number = await buyer.OrderAsync(_shop);
        await (await OrderDesk.OpenAsync(_shop, number)).ReachAsync(OrderStatus.Delivered);
        (await new Shopper(_shop.Api).RateAsync(product, 1)).Ok();
        Assert.Null(await StarsAsync());

        (await buyer.Shopper.RateAsync(product, 4)).Ok();
        Assert.Equal(4, await StarsAsync());

        (await buyer.Shopper.DeleteReviewAsync(product)).Ok();
        Assert.Null(await StarsAsync());

        async Task<int?> StarsAsync() =>
            Assert.Single(await ToRateAsync(buyer.Shopper, number)).GetProperty("rating") is { ValueKind: JsonValueKind.Number } stars
                ? stars.GetInt32()
                : null;
    }

    private static string? NameOf(JsonElement product) => product.GetProperty("name").GetString();

    private static Task<Answer> ReadAsync(Shopper shopper, string number, string lang = "en") =>
        shopper.SendAsync(HttpMethod.Get, $"/me/orders/{number}?lang={lang}");

    private static async Task<List<JsonElement>> ToRateAsync(Shopper shopper, string number, string lang = "en") =>
        [.. (await ReadAsync(shopper, number, lang)).Ok().Json.GetProperty("toRate").EnumerateArray()];

    private static async Task<bool> IsVerifiedAsync(Shopper shopper, int product) =>
        (await shopper.MyReviewAsync(product)).Ok().Json.GetProperty("review").GetProperty("isVerified").GetBoolean();
}
