using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T017 (011, US1, FR-008): one of her orders, as she ordered it.</summary>
public sealed class MyOrderTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    public async ValueTask InitializeAsync() => _shop = await OrderSetup.StartAsync(backing);

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task She_reads_her_order_in_her_language()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 2));
        var number = (await buyer.PlaceAsync(
            await buyer.SeenAsync(_shop.Cairo), recipient: new { name = "Sara Hassan", phone = "01234567890" }, note: "Ring twice"))
            .Created().Text("orderNumber")!;

        var answer = (await ReadAsync(buyer.Shopper, number)).Ok();

        Assert.Equal("no-store", answer.CacheControl);
        var order = answer.Json;
        Assert.Equal((number, "Pending", _shop.Api.Clock.UtcNow, "Ring twice"), (
            answer.Text("orderNumber"), answer.Text("status"), order.GetProperty("placedAt").GetDateTime(), answer.Text("note")));
        Assert.Equal((2, 2400m, 50m, 2450m, 2450m), (
            order.GetProperty("itemsCount").GetInt32(), Amount(order, "subtotal"), Amount(order, "shippingFee"), Amount(order, "total"),
            Amount(order, "amountToCollect")));
        Assert.True(order.GetProperty("canCancel").GetBoolean());

        var item = Assert.Single(order.GetProperty("items").EnumerateArray());
        Assert.Equal(("Evening dress", dress, 2, 1200m, 2400m, false), (
            item.GetProperty("name").GetString(), item.GetProperty("variantId").GetInt32(), item.GetProperty("quantity").GetInt32(),
            Amount(item, "unitPrice"), Amount(item, "lineTotal"), item.GetProperty("returned").GetBoolean()));

        var delivery = order.GetProperty("delivery");
        (string Field, string Value)[] expected =
        [
            ("recipientName", "Sara Hassan"), ("recipientPhone", "+201234567890"), ("governorate", "Cairo"), ("city", "Downtown"),
            ("area", "Garden City"), ("street", OrderSetup.Street), ("building", "12"), ("floor", "4"), ("apartment", "9"),
            ("landmark", "By the mosque"), ("extraPhone", "+201198765432"),
        ];
        Assert.All(expected, pair => Assert.Equal(pair.Value, delivery.GetProperty(pair.Field).GetString()));

        var step = Assert.Single(order.GetProperty("timeline").EnumerateArray());
        Assert.Equal(["status", "at"], step.EnumerateObject().Select(field => field.Name)); // Never who, or a note of the staff.
        Assert.Equal(("Pending", _shop.Api.Clock.UtcNow), (step.GetProperty("status").GetString(), step.GetProperty("at").GetDateTime()));

        var arabic = (await ReadAsync(buyer.Shopper, number, "ar")).Ok().Json;
        Assert.Equal(("فستان سهرة", "القاهرة"), (
            arabic.GetProperty("items")[0].GetProperty("name").GetString(), arabic.GetProperty("delivery").GetProperty("governorate").GetString()));
    }

    [Fact]
    public async Task Another_customers_order_and_an_unknown_number_look_the_same()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1));
        var number = await buyer.OrderAsync(_shop);
        var other = await _shop.SignedInAsync("01234567890");

        foreach (var unknown in new[] { number, "DK-261215-", "nothing" })
        {
            (await ReadAsync(other, unknown)).Refused(HttpStatusCode.NotFound, "ORDER_NOT_FOUND");
        }

        (await ReadAsync(new Shopper(_shop.Api), number)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
    }

    [Fact]
    public async Task An_order_keeps_what_the_product_was_called_and_cost()
    {
        var (product, dress) = await _shop.Catalog.StockedAsync(8);
        var (deleted, scarf) = await _shop.Catalog.StockedAsync(8, "Silk scarf");
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1), (scarf, 1));
        var number = await buyer.OrderAsync(_shop);
        var before = (await ReadAsync(buyer.Shopper, number)).Ok().Body;

        await _shop.SetPriceAsync(product, 900);
        var current = (await _shop.Owner.GetAsync($"/products/{product}")).Ok().Json;
        (await _shop.Owner.PutAsync($"/products/{product}", _shop.Catalog.Body("Another name") with { RowVersion = Version(current) })).Ok();
        (await _shop.Owner.DeleteAsync($"/products/{deleted}")).Ok();

        Assert.Equal(before, (await ReadAsync(buyer.Shopper, number)).Ok().Body);
    }

    [Fact]
    public async Task The_files_of_an_ordered_picture_stay_when_the_product_loses_it()
    {
        var (product, dress) = await _shop.Catalog.StockedAsync(8);
        var images = (await _shop.Owner.UploadManyAsync($"/products/{product}/images",
            ("b.png", Pictures.Png(40, 50), "image/png"), ("c.png", Pictures.Png(40, 50), "image/png"))).Ok().Json.GetProperty("images");
        var (ordered, unused) = (images[0], images[1]); // The third stays, because a published product needs one.
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1));
        var number = await buyer.OrderAsync(_shop);
        var (orderedFile, unusedFile) = (FileOf(ordered), FileOf(unused));
        Assert.True(File.Exists(orderedFile) && File.Exists(unusedFile));

        (await _shop.Owner.DeleteAsync($"/products/{product}/images/{Id(ordered)}")).Ok();
        (await _shop.Owner.DeleteAsync($"/products/{product}/images/{Id(unused)}")).Ok();

        // They are deleted one after the other, so the ordered one would have gone first.
        await Eventually.TrueAsync(() => Task.FromResult(!File.Exists(unusedFile)), TimeSpan.FromSeconds(10));
        Assert.True(File.Exists(orderedFile));
        Assert.Equal(ordered.GetProperty("url").GetString(),
            (await ReadAsync(buyer.Shopper, number)).Ok().Json.GetProperty("items")[0].GetProperty("imageUrl").GetString());
    }

    private static Task<Answer> ReadAsync(Shopper shopper, string number, string lang = "en") =>
        shopper.SendAsync(HttpMethod.Get, $"/me/orders/{number}?lang={lang}");

    private static decimal Amount(JsonElement of, string name) => of.GetProperty(name).GetDecimal();

    private string FileOf(JsonElement image) =>
        image.GetProperty("url").GetString()!.Replace(AdminApi.ImagesAddress, _shop.Api.UploadsFolder, StringComparison.Ordinal);
}
