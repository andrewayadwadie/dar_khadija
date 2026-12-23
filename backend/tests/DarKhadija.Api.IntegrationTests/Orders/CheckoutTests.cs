using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T013 (011, US1, FR-002, FR-004): what the checkout page shows before she confirms.</summary>
public sealed class CheckoutTests(Backing backing) : IAsyncLifetime
{
    private const string Mobile = "01012345678";

    private OrderSetup _shop = null!;

    public async ValueTask InitializeAsync() => _shop = await OrderSetup.StartAsync(backing);

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task She_sees_her_lines_and_what_delivery_costs_and_takes()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(40);
        var (_, scarf) = await _shop.Catalog.StockedAsync(40, "Silk scarf");
        var shopper = await _shop.SignedInAsync();
        (await shopper.AddAsync(dress, 2)).Ok();
        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await shopper.AddAsync(scarf)).Ok();

        var answer = (await Buyer.QuoteAsync(shopper, _shop.Cairo)).Ok();
        Assert.Equal("no-store", answer.CacheControl);
        var cairo = answer.Json;
        Assert.Equal([(scarf, 1), (dress, 2)], Lines(cairo, "lines"));
        Assert.Empty(Lines(cairo, "leftOut"));
        Assert.Equal((3, 3600m, 3650m), (cairo.GetProperty("itemsCount").GetInt32(), Amount(cairo, "subtotal"), Amount(cairo, "total")));
        Assert.Equal((50m, false, 1, 3), Shipping(cairo));
        Assert.Equal("Silk scarf", cairo.GetProperty("lines")[0].GetProperty("name").GetString());
        AssertNull(cairo, "freeShipping", "blockedBy", "maxTotal");

        var giza = (await Buyer.QuoteAsync(shopper, _shop.Giza, "ar")).Ok().Json;
        Assert.Equal((70m, false, 2, 4), Shipping(giza));
        Assert.Equal(3670m, Amount(giza, "total"));
        Assert.Equal("فستان سهرة", giza.GetProperty("lines")[0].GetProperty("name").GetString());
    }

    [Fact]
    public async Task Without_a_governorate_there_is_no_fee_and_no_total()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(40);
        var shopper = await _shop.SignedInAsync();

        var empty = (await Buyer.QuoteAsync(shopper, _shop.Cairo)).Ok().Json;
        Assert.Empty(Lines(empty, "lines"));
        AssertNull(empty, "shipping", "total");

        (await shopper.AddAsync(dress)).Ok();
        var quote = (await Buyer.QuoteAsync(shopper)).Ok().Json;
        Assert.Equal(1200m, Amount(quote, "subtotal"));
        AssertNull(quote, "shipping", "total");
    }

    [Fact]
    public async Task Delivery_is_free_from_exactly_the_threshold()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(40);
        var shopper = await _shop.SignedInAsync();
        (await shopper.AddAsync(dress)).Ok();

        await _shop.ChangeSettingsAsync(freeFrom: 1200.01m);
        var almost = (await Buyer.QuoteAsync(shopper, _shop.Cairo)).Ok().Json;
        Assert.Equal((50m, false, 1, 3), Shipping(almost));
        Assert.Equal(0.01m, Amount(almost.GetProperty("freeShipping"), "remaining"));

        await _shop.ChangeSettingsAsync(freeFrom: 1200);
        var free = (await Buyer.QuoteAsync(shopper, _shop.Cairo)).Ok().Json;
        Assert.Equal((0m, true, 1, 3), Shipping(free));
        Assert.Equal((1200m, 0m), (Amount(free, "total"), Amount(free.GetProperty("freeShipping"), "remaining")));
    }

    [Fact]
    public async Task What_cannot_be_bought_is_left_out_and_fewer_pieces_are_counted_as_such()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var (_, soldOut) = await _shop.Catalog.StockedAsync(8, "Sold out dress");
        var (hidden, hiddenVariant) = await _shop.Catalog.StockedAsync(8, "Hidden dress");
        var shopper = await _shop.SignedInAsync();
        foreach (var variant in new[] { dress, soldOut, hiddenVariant })
        {
            (await shopper.AddAsync(variant, 5)).Ok();
        }

        await _shop.Catalog.AdjustStockAsync(dress, -5);
        await _shop.Catalog.AdjustStockAsync(soldOut, -8);
        (await _shop.Owner.PostAsync($"/products/{hidden}/archive")).Ok();

        var quote = (await Buyer.QuoteAsync(shopper, _shop.Cairo)).Ok().Json;

        Assert.Equal([(dress, 3)], Lines(quote, "lines"));
        Assert.Equal((3, 3650m), (quote.GetProperty("itemsCount").GetInt32(), Amount(quote, "total")));
        Assert.Equal(["QUANTITY_REDUCED"], Warnings(quote.GetProperty("lines")[0]));
        Assert.Equal(["Hidden dress UNAVAILABLE", "Sold out dress OUT_OF_STOCK"], quote.GetProperty("leftOut").EnumerateArray()
            .Select(line => $"{line.GetProperty("name").GetString()} {Assert.Single(Warnings(line))}").Order());
    }

    [Fact]
    public async Task A_governorate_without_delivery_is_refused()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var shopper = await _shop.SignedInAsync();
        (await shopper.AddAsync(dress)).Ok();

        foreach (var governorate in new[] { _shop.Alexandria, 9999 })
        {
            (await Buyer.QuoteAsync(shopper, governorate)).Refused(HttpStatusCode.Conflict, "GOVERNORATE_NOT_SERVED");
        }
    }

    [Fact]
    public async Task She_is_told_before_she_fills_anything_in_that_a_limit_is_reached()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(40);
        await _shop.ChangeSettingsAsync(maxOrderTotal: 1250);
        var buyer = await _shop.BuyerAsync(Mobile, (dress, 1));

        // Exactly the maximum is fine. It counts shipping, so it is compared only once she has chosen a governorate.
        var most = (await Buyer.QuoteAsync(buyer.Shopper, _shop.Cairo)).Ok().Json;
        Assert.Equal(1250m, Amount(most, "maxTotal"));
        AssertNull(most, "blockedBy");
        AssertNull((await Buyer.QuoteAsync(buyer.Shopper)).Ok().Json, "blockedBy");
        Assert.Equal("COD_LIMIT_EXCEEDED", (await Buyer.QuoteAsync(buyer.Shopper, _shop.Giza)).Ok().Text("blockedBy"));

        await _shop.ChangeSettingsAsync(maxOpenOrders: 1);
        await buyer.OrderAsync(_shop);
        Assert.Equal("TOO_MANY_OPEN_ORDERS", (await Buyer.QuoteAsync(buyer.Shopper)).Ok().Text("blockedBy"));

        // Other customers are not held up by her orders.
        AssertNull((await Buyer.QuoteAsync(await _shop.SignedInAsync("01234567890"))).Ok().Json, "blockedBy");
    }

    [Fact]
    public async Task Reading_changes_nothing()
    {
        var (product, dress) = await _shop.Catalog.StockedAsync(8);
        var shopper = await _shop.SignedInAsync();
        (await shopper.AddAsync(dress, 5)).Ok();
        await _shop.SetPriceAsync(product, 1000);
        await _shop.Catalog.AdjustStockAsync(dress, -5);
        var before = await _shop.StateAsync(shopper);

        for (var time = 0; time < 2; time++)
        {
            var line = (await Buyer.QuoteAsync(shopper, _shop.Cairo)).Ok().Json.GetProperty("lines")[0];
            Assert.Equal(["PRICE_CHANGED", "QUANTITY_REDUCED"], Warnings(line));
            Assert.Equal(1000m, Amount(line, "unitPrice"));
        }

        Assert.Equal(before, await _shop.StateAsync(shopper));
    }

    [Fact]
    public async Task Only_a_signed_in_customer_can_check_out()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var guest = new Shopper(_shop.Api);
        (await guest.AddAsync(dress)).Ok();

        var refused = await Buyer.QuoteAsync(guest, _shop.Cairo);

        refused.Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        Assert.Equal("no-store", refused.CacheControl);
        (await new Buyer(guest, 1).PlaceAsync(new { })).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
    }

    private static (int Variant, int Quantity)[] Lines(JsonElement quote, string part) => [.. quote.GetProperty(part).EnumerateArray()
        .Select(line => (line.GetProperty("variantId").GetInt32(), line.GetProperty("quantity").GetInt32()))];

    private static string[] Warnings(JsonElement line) =>
        [.. line.GetProperty("warnings").EnumerateArray().Select(warning => warning.GetString()!)];

    private static decimal Amount(JsonElement of, string name) => of.GetProperty(name).GetDecimal();

    private static (decimal Fee, bool IsFree, int Min, int Max) Shipping(JsonElement quote)
    {
        var shipping = quote.GetProperty("shipping");
        return (Amount(shipping, "fee"), shipping.GetProperty("isFree").GetBoolean(),
            shipping.GetProperty("deliveryDaysMin").GetInt32(), shipping.GetProperty("deliveryDaysMax").GetInt32());
    }

    private static void AssertNull(JsonElement quote, params string[] names) => Assert.All(names, name =>
        Assert.True(!quote.TryGetProperty(name, out var value) || value.ValueKind == JsonValueKind.Null, name));
}
