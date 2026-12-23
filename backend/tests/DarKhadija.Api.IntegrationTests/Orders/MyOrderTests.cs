using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T017 and T033 (011, US1, US2, FR-007, FR-008): her orders as she ordered them, and cancelling one.</summary>
public sealed class MyOrderTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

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

    [Fact]
    public async Task Her_orders_are_listed_newest_first_ten_a_page()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(40);
        var (_, scarf) = await _shop.Catalog.StockedAsync(40, "Silk scarf");
        await _shop.ChangeSettingsAsync(maxOpenOrders: 20);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 2), (scarf, 1));
        List<string> numbers = [await buyer.OrderAsync(_shop)];
        while (numbers.Count < 11)
        {
            _shop.Api.Clock.Advance(TimeSpan.FromMinutes(1));
            (await buyer.Shopper.AddAsync(dress)).Ok();
            numbers.Insert(0, await buyer.OrderAsync(_shop));
        }

        await (await _shop.BuyerAsync("01234567890", (dress, 1))).OrderAsync(_shop);

        var first = (await ListAsync(buyer.Shopper)).Ok();
        var second = (await ListAsync(buyer.Shopper, 2)).Ok();

        Assert.Equal("no-store", first.CacheControl);
        Assert.Equal((1, 10, 11), (
            first.Json.GetProperty("page").GetInt32(), first.Json.GetProperty("pageSize").GetInt32(), first.Json.GetProperty("total").GetInt32()));
        Assert.Equal(numbers, NumbersOf(first).Concat(NumbersOf(second)));
        var oldest = Assert.Single(second.Json.GetProperty("items").EnumerateArray());
        Assert.Equal(["orderNumber", "status", "placedAt", "total", "itemsCount", "images"], oldest.EnumerateObject().Select(field => field.Name));
        Assert.Equal(("Pending", 3650m, 3, 2), (
            oldest.GetProperty("status").GetString(), Amount(oldest, "total"), oldest.GetProperty("itemsCount").GetInt32(),
            oldest.GetProperty("images").GetArrayLength()));
        Assert.StartsWith(AdminApi.ImagesAddress, oldest.GetProperty("images")[0].GetString(), StringComparison.Ordinal);

        (await ListAsync(buyer.Shopper, 0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await ListAsync(new Shopper(_shop.Api))).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        Assert.Equal(0, (await ListAsync(await _shop.SignedInAsync("01198765432"))).Ok().Json.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Cancelling_puts_every_piece_back_and_leaves_nothing_to_pay()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(40);
        var (few, scarf) = await _shop.Catalog.StockedAsync(1, "Silk scarf");
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile);
        foreach (var reason in CancelReasons.For(OrderActorType.Customer))
        {
            (await buyer.Shopper.AddAsync(dress, 2)).Ok();
            (await buyer.Shopper.AddAsync(scarf)).Ok();
            var number = await buyer.OrderAsync(_shop);
            _shop.Api.Clock.Advance(TimeSpan.FromMinutes(1));
            _shop.Storefront.Clear();

            var cancelled = (await CancelAsync(buyer.Shopper, number, $"{reason}")).Ok();

            Assert.Equal((number, "Cancelled"), (cancelled.Text("orderNumber"), cancelled.Text("status")));
            Assert.Equal((2450m + 1200m, 0m), (Amount(cancelled.Json, "total"), Amount(cancelled.Json, "amountToCollect")));
            Assert.False(cancelled.Json.GetProperty("canCancel").GetBoolean());
            Assert.Equal(["Pending", "Cancelled"], TimelineOf(cancelled));
            Assert.True(JsonElement.DeepEquals(cancelled.Json, (await ReadAsync(buyer.Shopper, number)).Ok().Json));

            // The scarf can be bought again. From 38 dresses to 40 shoppers see no difference, so its pages stay.
            Assert.Equal(["best-sellers", "catalog", $"product:{few}"], _shop.Storefront.Tags.Order());
            Assert.Equal((40, 1), (await _shop.StockAsync(dress), await _shop.StockAsync(scarf)));
            var order = (await _shop.OrdersAsync())[^1];
            Assert.Equal((reason, _shop.Api.Clock.UtcNow), (order.CancelReason, order.CancelledAt));
            Assert.Equal([(dress, 2, 40), (scarf, 1, 1)], await _shop.Api.WithDbAsync(async db => (await db.StockMovements.AsNoTracking()
                .Where(movement => movement.OrderId == order.Id && movement.Reason == StockReason.OrderCancel && movement.AdminUserId == null)
                .OrderBy(movement => movement.VariantId).ToListAsync(Token))
                .Select(movement => (movement.VariantId, movement.Change, movement.QuantityAfter))));
        }

        await _shop.AssertStockEqualsMovementsAsync();
        Assert.DoesNotContain(await _shop.Api.AuditAsync(), entry => entry.EntityType == nameof(Order));
    }

    [Fact]
    public async Task Only_her_own_pending_order_can_be_cancelled_with_one_of_her_reasons()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1));
        var number = await buyer.OrderAsync(_shop);
        var other = await _shop.SignedInAsync("01234567890");

        (await CancelAsync(buyer.Shopper, number, nameof(CancelReason.Suspicious))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await CancelAsync(buyer.Shopper, number, "99")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await CancelAsync(other, number)).Refused(HttpStatusCode.NotFound, "ORDER_NOT_FOUND");
        (await CancelAsync(buyer.Shopper, "DK-261215-")).Refused(HttpStatusCode.NotFound, "ORDER_NOT_FOUND");
        (await CancelAsync(new Shopper(_shop.Api), number)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        await _shop.MoveAsync(number, OrderStatus.Confirmed);
        (await CancelAsync(buyer.Shopper, number)).Refused(HttpStatusCode.Conflict, "ORDER_NOT_CANCELLABLE");

        Assert.Equal((OrderStatus.Confirmed, 7), (Assert.Single(await _shop.OrdersAsync()).Status, await _shop.StockAsync(dress)));
        Assert.False((await ReadAsync(buyer.Shopper, number)).Ok().Json.GetProperty("canCancel").GetBoolean());
    }

    [Fact]
    public async Task Cancelling_twice_at_once_gives_the_stock_back_once()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 3));
        var number = await buyer.OrderAsync(_shop);

        var answers = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Task.Run(() => CancelAsync(buyer.Shopper, number))));

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.OK);
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.OK),
            answer => answer.Refused(HttpStatusCode.Conflict, "ORDER_NOT_CANCELLABLE"));
        Assert.Equal(8, await _shop.StockAsync(dress));
        await _shop.AssertStockEqualsMovementsAsync();
    }

    [Fact]
    public async Task She_never_sees_who_changed_it_or_what_the_staff_wrote()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1));
        var number = await buyer.OrderAsync(_shop);

        await _shop.MoveAsync(number, OrderStatus.Confirmed, note: "Sounded unsure");
        await _shop.MoveAsync(number, OrderStatus.Cancelled, CancelReason.Suspicious, "Fake address");

        var order = (await ReadAsync(buyer.Shopper, number)).Ok();
        Assert.Equal(["Pending", "Confirmed", "Cancelled"], TimelineOf(order));
        foreach (var answer in new[] { order.Body, (await ListAsync(buyer.Shopper)).Ok().Body })
        {
            Assert.All(["Sounded", "Fake", "Suspicious", "Name of", "admin", "reason"],
                hidden => Assert.DoesNotContain(hidden, answer, StringComparison.OrdinalIgnoreCase));
        }
    }

    private static Task<Answer> ListAsync(Shopper shopper, int page = 1) => shopper.SendAsync(HttpMethod.Get, $"/me/orders?page={page}&lang=en");

    private static Task<Answer> CancelAsync(Shopper shopper, string number, string reason = nameof(CancelReason.ChangedMind)) =>
        shopper.SendAsync(HttpMethod.Post, $"/me/orders/{number}/cancel?lang=en", new { reason });

    private static IEnumerable<string?> NumbersOf(Answer list) =>
        list.Json.GetProperty("items").EnumerateArray().Select(order => order.GetProperty("orderNumber").GetString());

    private static IEnumerable<string?> TimelineOf(Answer order) =>
        order.Json.GetProperty("timeline").EnumerateArray().Select(step => step.GetProperty("status").GetString());

    private static Task<Answer> ReadAsync(Shopper shopper, string number, string lang = "en") =>
        shopper.SendAsync(HttpMethod.Get, $"/me/orders/{number}?lang={lang}");

    private static decimal Amount(JsonElement of, string name) => of.GetProperty(name).GetDecimal();

    private string FileOf(JsonElement image) =>
        image.GetProperty("url").GetString()!.Replace(AdminApi.ImagesAddress, _shop.Api.UploadsFolder, StringComparison.Ordinal);
}
