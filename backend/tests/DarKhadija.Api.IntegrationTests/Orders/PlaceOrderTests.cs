using System.Net;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T014 (011, US1, FR-005, SC-000): her bag becomes an order, or nothing at all happens.</summary>
public sealed class PlaceOrderTests(Backing backing) : IAsyncLifetime
{
    private const string Mobile = CustomerSignIn.Mobile;

    private OrderSetup _shop = null!;

    /// <summary>40 pieces at 1200.</summary>
    private (int Product, int Variant) _dress;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        _dress = await _shop.Catalog.StockedAsync(40);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Her_bag_becomes_a_pending_order_and_its_pieces_leave_the_stock()
    {
        var (_, scarf) = await _shop.Catalog.StockedAsync(6, "Silk scarf");
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 2), (scarf, 1));

        var placed = await buyer.PlaceAsync(await buyer.SeenAsync(_shop.Cairo), note: "  Call first\r\nplease ");

        Assert.Equal((HttpStatusCode.Created, "no-store"), (placed.Status, placed.CacheControl));
        Assert.Equal(["orderNumber", "total"], placed.Json.EnumerateObject().Select(field => field.Name));
        Assert.Equal(3650m, placed.Json.GetProperty("total").GetDecimal());

        var order = Assert.Single(await _shop.OrdersAsync());
        Assert.Matches(@"\ADK-261215-\d{4}\z", order.Number);
        Assert.Equal(placed.Text("orderNumber"), order.Number);
        Assert.Equal((OrderStatus.Pending, PaymentMethod.CashOnDelivery, Language.En), (order.Status, order.PaymentMethod, order.Locale));
        Assert.Equal((3600m, 50m, 3650m, 3650m), (order.Subtotal, order.ShippingFee, order.Total, order.AmountToCollect));
        Assert.Equal((CustomerSignIn.Name, "+201012345678", false), (order.RecipientName, order.RecipientPhone?.Value, order.HasOtherRecipient));
        Assert.Equal((_shop.Cairo, "Cairo", "Downtown", OrderSetup.Street), (order.GovernorateId, order.GovernorateName.En, order.City, order.Street));
        Assert.Equal("Call first\nplease", order.CustomerNote);
        Assert.Equal([("Evening dress", 2, 2400m), ("Silk scarf", 1, 1200m)],
            order.Items.OrderBy(item => item.VariantId).Select(item => (item.ProductName.En, item.Quantity, item.LineTotal)));
        Assert.All(order.Items, item =>
        {
            Assert.NotEmpty(item.Sku);
            Assert.StartsWith(AdminApi.ImagesAddress, item.ImageUrl, StringComparison.Ordinal);
        });
        Assert.Equal((OrderEventKind.Placed, OrderActorType.Customer), (Assert.Single(order.History).Kind, order.History[0].ActorType));

        Assert.Equal((38, 5), (await _shop.StockAsync(_dress.Variant), await _shop.StockAsync(scarf)));
        var movements = await _shop.Api.WithDbAsync(db => db.StockMovements.AsNoTracking()
            .Where(movement => movement.OrderId == order.Id).OrderBy(movement => movement.VariantId).ToListAsync(Token));
        Assert.Equal([(_dress.Variant, -2, 38, StockReason.Order, null), (scarf, -1, 5, StockReason.Order, null)],
            movements.Select(movement => (movement.VariantId, movement.Change, movement.QuantityAfter, movement.Reason, movement.AdminUserId)));
        Assert.Empty(await buyer.Shopper.CartAsync());
        await _shop.AssertStockEqualsMovementsAsync();
    }

    [Fact]
    public async Task The_day_in_the_number_is_the_one_in_cairo()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        _shop.Api.Clock.UtcNow = new DateTime(2026, 12, 15, 22, 0, 0, DateTimeKind.Utc); // Midnight in Cairo.
        await buyer.Shopper.RenewAsync();

        Assert.StartsWith("DK-261216-", await buyer.OrderAsync(_shop), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Someone_else_can_receive_it_and_her_account_stays_as_it_is()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        var before = await AccountAsync(buyer);

        (await buyer.PlaceAsync(
            await buyer.SeenAsync(_shop.Cairo), recipient: new { name = " Sara Hassan ", phone = "٠١٢٣٤٥٦٧٨٩٠" }, lang: "ar")).Created();

        var order = Assert.Single(await _shop.OrdersAsync());
        Assert.Equal(("Sara Hassan", "+201234567890", true, Language.Ar), (
            order.RecipientName, order.RecipientPhone?.Value, order.HasOtherRecipient, order.Locale));
        Assert.Contains("sara hassan", order.SearchName, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("mona", order.SearchName, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(before, await AccountAsync(buyer));
    }

    [Fact]
    public async Task An_address_typed_for_this_order_is_not_saved_in_her_account()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        var before = await AccountAsync(buyer);

        (await buyer.SendAsync(new
        {
            address = _shop.TypedAddress(_shop.Giza),
            seen = await buyer.SeenAsync(_shop.Giza),
            idempotencyKey = Guid.NewGuid(),
        })).Created();

        var order = Assert.Single(await _shop.OrdersAsync());
        Assert.Equal((_shop.Giza, 70m, "+201198765432"), (order.GovernorateId, order.ShippingFee, order.ExtraPhone?.Value));
        Assert.Equal(before, await AccountAsync(buyer));
    }

    [Fact]
    public async Task Lines_that_were_left_out_stay_in_the_bag()
    {
        var (_, soldOut) = await _shop.Catalog.StockedAsync(3, "Sold out dress");
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1), (soldOut, 2));
        await _shop.Catalog.AdjustStockAsync(soldOut, -3);

        await buyer.OrderAsync(_shop);

        Assert.Equal([(soldOut, 2)], await buyer.Shopper.CartAsync());
        Assert.Equal(_dress.Variant, Assert.Single(Assert.Single(await _shop.OrdersAsync()).Items).VariantId);
    }

    [Fact]
    public async Task She_orders_the_pieces_that_are_left_once_she_has_seen_how_many()
    {
        var (_, few) = await _shop.Catalog.StockedAsync(8, "Few dress");
        var buyer = await _shop.BuyerAsync(Mobile, (few, 4));
        await _shop.Catalog.AdjustStockAsync(few, -6);

        await buyer.OrderAsync(_shop);

        Assert.Equal(2, Assert.Single(Assert.Single(await _shop.OrdersAsync()).Items).Quantity);
        Assert.Equal(0, await _shop.StockAsync(few));
        Assert.Empty(await buyer.Shopper.CartAsync());
    }

    [Fact]
    public async Task The_same_key_again_answers_with_the_same_order()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        var (seen, key) = (await buyer.SeenAsync(_shop.Cairo), Guid.NewGuid());
        var first = await buyer.PlaceAsync(seen, key);
        first.Created();
        (await buyer.Shopper.AddAsync(_dress.Variant, 3)).Ok(); // She goes on shopping.
        var before = await _shop.StateAsync(buyer.Shopper);

        var again = await buyer.PlaceAsync(seen, key);

        Assert.Equal((HttpStatusCode.OK, first.Body), (again.Status, again.Body));
        Assert.Equal(before, await _shop.StateAsync(buyer.Shopper));

        // The key of another customer's browser is another key.
        var other = await _shop.BuyerAsync("01234567890", (_dress.Variant, 1));
        (await other.PlaceAsync(await other.SeenAsync(_shop.Cairo), key)).Created();
    }

    [Theory]
    [InlineData("price")]
    [InlineData("two prices with the same total")]
    [InlineData("fee")]
    [InlineData("threshold")]
    public async Task A_changed_price_is_never_charged_before_she_has_seen_it(string changed)
    {
        var (scarfProduct, scarf) = await _shop.Catalog.StockedAsync(6, "Silk scarf");
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1), (scarf, 1));
        var (seen, key) = (await buyer.SeenAsync(_shop.Cairo), Guid.NewGuid());
        switch (changed)
        {
            case "price":
                await _shop.SetPriceAsync(_dress.Product, 1100); // Lower counts too: the total she confirmed is wrong.
                break;
            case "two prices with the same total":
                await _shop.SetPriceAsync(_dress.Product, 1300);
                await _shop.SetPriceAsync(scarfProduct, 1100);
                break;
            case "fee":
                await _shop.ChangeSettingsAsync(fee: 60);
                break;
            default:
                await _shop.ChangeSettingsAsync(freeFrom: 2000);
                break;
        }

        await RefusedAsync(buyer, () => buyer.PlaceAsync(seen, key), HttpStatusCode.Conflict, "PRICE_CHANGED");

        // She sees the new amounts and confirms again. The refusal left the key free.
        var now = await Buyer.QuoteAsync(buyer.Shopper, _shop.Cairo);
        (await buyer.PlaceAsync(Buyer.Seen(now), key)).Created();
        Assert.Equal(now.Json.GetProperty("total").GetDecimal(), Assert.Single(await _shop.OrdersAsync()).Total);
    }

    [Fact]
    public async Task Pieces_that_are_gone_by_now_are_refused()
    {
        var (_, few) = await _shop.Catalog.StockedAsync(4, "Few dress");
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1), (few, 3));
        var seen = await buyer.SeenAsync(_shop.Cairo);

        await _shop.Catalog.AdjustStockAsync(few, -2);
        await RefusedAsync(buyer, () => buyer.PlaceAsync(seen), HttpStatusCode.Conflict, "OUT_OF_STOCK");

        await _shop.Catalog.AdjustStockAsync(few, -2);
        await RefusedAsync(buyer, () => buyer.PlaceAsync(seen), HttpStatusCode.Conflict, "OUT_OF_STOCK");
    }

    [Fact]
    public async Task A_bag_that_changed_on_another_device_is_refused()
    {
        var (_, scarf) = await _shop.Catalog.StockedAsync(6, "Silk scarf");
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        var seen = await buyer.SeenAsync(_shop.Cairo);

        (await buyer.Shopper.AddAsync(_dress.Variant)).Ok();
        await RefusedAsync(buyer, () => buyer.PlaceAsync(seen), HttpStatusCode.Conflict, "BAG_CHANGED");

        (await buyer.Shopper.ChangeAsync(_dress.Variant, 1)).Ok();
        (await buyer.Shopper.AddAsync(scarf)).Ok();
        await RefusedAsync(buyer, () => buyer.PlaceAsync(seen), HttpStatusCode.Conflict, "BAG_CHANGED");
    }

    [Fact]
    public async Task There_is_no_order_without_something_to_buy()
    {
        var (hidden, variant) = await _shop.Catalog.StockedAsync(4, "Hidden dress");
        var buyer = await _shop.BuyerAsync(Mobile);
        var nothing = await buyer.SeenAsync(_shop.Cairo);
        await RefusedAsync(buyer, () => buyer.PlaceAsync(nothing), HttpStatusCode.Conflict, "CART_EMPTY");

        (await buyer.Shopper.AddAsync(variant)).Ok();
        (await _shop.Owner.PostAsync($"/products/{hidden}/archive")).Ok();
        await RefusedAsync(buyer, () => buyer.PlaceAsync(nothing), HttpStatusCode.Conflict, "CART_EMPTY");
    }

    [Fact]
    public async Task Both_limits_of_the_owner_are_kept()
    {
        await _shop.ChangeSettingsAsync(maxOrderTotal: 1249.99m, maxOpenOrders: 1);
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        var seen = await buyer.SeenAsync(_shop.Cairo);
        await RefusedAsync(buyer, () => buyer.PlaceAsync(seen), HttpStatusCode.Conflict, "COD_LIMIT_EXCEEDED");

        await _shop.ChangeSettingsAsync(maxOrderTotal: 1250, maxOpenOrders: 1);
        (await buyer.PlaceAsync(seen)).Created();
        (await buyer.Shopper.AddAsync(_dress.Variant)).Ok();
        await RefusedAsync(buyer, () => buyer.PlaceAsync(seen), HttpStatusCode.Conflict, "TOO_MANY_OPEN_ORDERS");

        // An order that has come to its end makes room for another.
        await _shop.Api.WithDbAsync(db => db.Orders.ExecuteUpdateAsync(
            set => set.SetProperty(order => order.Status, OrderStatus.Delivered), Token));
        (await buyer.PlaceAsync(seen)).Created();
    }

    [Fact]
    public async Task An_address_must_be_hers_and_the_shop_must_deliver_there()
    {
        var other = await _shop.SignedInAsync("01234567890");
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        var seen = await buyer.SeenAsync(_shop.Giza);
        var hers = await _shop.AddressAsync(buyer.Shopper, _shop.Giza);

        foreach (var address in new[] { await _shop.AddressAsync(other), 9999 })
        {
            await RefusedAsync(
                buyer, () => (buyer with { AddressId = address }).PlaceAsync(seen), HttpStatusCode.NotFound, "ADDRESS_NOT_FOUND");
        }

        await _shop.ChangeSettingsAsync(toGiza: false);
        await RefusedAsync(
            buyer, () => (buyer with { AddressId = hers }).PlaceAsync(seen), HttpStatusCode.Conflict, "GOVERNORATE_NOT_SERVED");
        await RefusedAsync(
            buyer,
            () => buyer.SendAsync(new { address = _shop.TypedAddress(9999), seen, idempotencyKey = Guid.NewGuid() }),
            HttpStatusCode.Conflict, "GOVERNORATE_NOT_SERVED");
    }

    [Fact]
    public async Task What_she_typed_wrong_is_named()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        var seen = await buyer.SeenAsync(_shop.Cairo);
        var key = Guid.NewGuid();
        var typed = _shop.TypedAddress();

        await InvalidAsync(buyer, "recipientName", () => buyer.PlaceAsync(seen, recipient: new { name = "S", phone = "01234567890" }));
        await InvalidAsync(buyer, "recipientPhone", () => buyer.PlaceAsync(seen, recipient: new { name = "Sara", phone = "0223456789" }));
        await InvalidAsync(buyer, "note", () => buyer.PlaceAsync(seen, note: new string('x', 301)));
        await InvalidAsync(buyer, "city", () => buyer.SendAsync(
            new { address = new { governorateId = _shop.Cairo, city = " ", street = "a", building = "1" }, seen, idempotencyKey = key }));

        // The page never sends these.
        await InvalidAsync(buyer, "address", () => buyer.SendAsync(new { seen, idempotencyKey = key }));
        await InvalidAsync(buyer, "address", () => buyer.SendAsync(new { addressId = buyer.AddressId, address = typed, seen, idempotencyKey = key }));
        await InvalidAsync(buyer, "idempotencyKey", () => buyer.PlaceAsync(seen, Guid.Empty));
        await InvalidAsync(buyer, "seen.lines[0]", () => buyer.PlaceAsync(new { lines = new object?[] { null }, discount = 0, shippingFee = 50, total = 1250 }));
        await RefusedAsync(
            buyer, () => buyer.PlaceAsync(new { lines = (object?)null, discount = 0, shippingFee = 50, total = 1250 }),
            HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        await RefusedAsync(
            buyer, () => buyer.SendAsync(new { addressId = buyer.AddressId, idempotencyKey = key }),
            HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task A_blocked_customer_orders_nothing_more_and_keeps_her_earlier_orders()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        var earlier = await buyer.OrderAsync(_shop);
        (await buyer.Shopper.AddAsync(_dress.Variant)).Ok();
        var seen = await buyer.SeenAsync(_shop.Cairo);

        // Blocked while her order is on its way: it has passed the sign-in and waits for her row.
        Task<Answer>? late = null;
        await _shop.Api.SaveAsync(async db =>
        {
            await db.Customers.ExecuteUpdateAsync(set => set.SetProperty(customer => customer.IsBlocked, true), Token);
            late = Task.Run(() => buyer.PlaceAsync(seen), Token);
            await Eventually.TrueAsync(() => HoldsUpAnotherAsync(db), TimeSpan.FromSeconds(30));
            return true;
        });
        (await late!).Refused(HttpStatusCode.Forbidden, "CUSTOMER_BLOCKED");

        // From now on her session has ended.
        (await buyer.PlaceAsync(seen)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        var order = Assert.Single(await _shop.OrdersAsync());
        Assert.Equal((earlier, OrderStatus.Pending), (order.Number, order.Status));
        Assert.Equal(39, await _shop.StockAsync(_dress.Variant));
    }

    [Fact]
    public async Task Nothing_personal_is_logged_and_no_admin_is_named_in_the_audit_log()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        var audited = (await _shop.Api.AuditAsync()).Count;

        (await buyer.PlaceAsync(
            await buyer.SeenAsync(_shop.Cairo), recipient: new { name = "Sara Hassan", phone = "01234567890" }, note: "Ring twice")).Created();
        (await buyer.PlaceAsync(await buyer.SeenAsync(_shop.Cairo), recipient: new { name = "Sara Hassan", phone = "123" }))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        Assert.Equal(audited, (await _shop.Api.AuditAsync()).Count);
        string[] secrets = ["Sara Hassan", "1234567890", "Ring twice", OrderSetup.Street, "Downtown", "1012345678", "1198765432", CustomerSignIn.Name];
        Assert.DoesNotContain(_shop.Logs.Everything(), line =>
            secrets.Any(secret => line.Contains(secret, StringComparison.OrdinalIgnoreCase)));
    }

    [Fact]
    public async Task Cached_pages_are_cleared_only_when_shoppers_see_another_stock()
    {
        var (few, fewVariant) = await _shop.Catalog.StockedAsync(6, "Few dress");
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        _shop.Storefront.Clear();

        await buyer.OrderAsync(_shop); // 40 → 39
        Assert.Empty(_shop.Storefront.Tags);

        (await buyer.Shopper.AddAsync(_dress.Variant)).Ok();
        (await buyer.Shopper.AddAsync(fewVariant, 2)).Ok();
        await buyer.OrderAsync(_shop); // 39 → 38, and 6 → 4, which is shown as low.
        Assert.Equal(["best-sellers", "catalog", $"product:{few}"], _shop.Storefront.Tags.Order());

        _shop.Storefront.Clear();
        (await buyer.Shopper.AddAsync(fewVariant, 4)).Ok();
        await buyer.OrderAsync(_shop); // Sold out.
        Assert.Contains($"product:{few}", _shop.Storefront.Tags);
    }

    [Fact]
    public async Task One_address_places_a_limited_number_of_orders()
    {
        await using var shop = await OrderSetup.StartAsync(backing, new() { ["Checkout:AttemptsPer10Minutes"] = "2" });
        var shopper = await shop.SignedInAsync();
        var buyer = new Buyer(shopper, await shop.AddressAsync(shopper));
        var nothing = await buyer.SeenAsync(shop.Cairo);
        for (var time = 0; time < 2; time++)
        {
            (await buyer.PlaceAsync(nothing)).Refused(HttpStatusCode.Conflict, "CART_EMPTY");
        }

        var refused = await buyer.PlaceAsync(nothing);

        refused.Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
        Assert.NotNull(refused.RetryAfter);
        (await Buyer.QuoteAsync(shopper)).Ok(); // Looking is not limited.
        var elsewhere = await shop.SignedInAsync("01234567890", "10.1.0.2");
        (await new Buyer(elsewhere, await shop.AddressAsync(elsewhere)).PlaceAsync(nothing)).Refused(HttpStatusCode.Conflict, "CART_EMPTY");
    }

    /// <summary>The refusal, with stock, bag and orders as they were.</summary>
    private async Task<Answer> RefusedAsync(Buyer buyer, Func<Task<Answer>> place, HttpStatusCode status, string code)
    {
        var before = await _shop.StateAsync(buyer.Shopper);
        var answer = await place();
        answer.Refused(status, code);
        Assert.Equal(before, await _shop.StateAsync(buyer.Shopper));
        return answer;
    }

    private async Task InvalidAsync(Buyer buyer, string field, Func<Task<Answer>> place)
    {
        var refused = await RefusedAsync(buyer, place, HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal([field], refused.Json.GetProperty("errors").EnumerateObject().Select(error => error.Name));
    }

    private static async Task<string> AccountAsync(Buyer buyer) =>
        (await buyer.Shopper.ProfileAsync()).Ok().Body + (await buyer.Shopper.SendAsync(HttpMethod.Get, "/me/addresses")).Ok().Body;

    /// <summary>Whether another connection is waiting for a row that this one holds.</summary>
    private static async Task<bool> HoldsUpAnotherAsync(AppDbContext db) => await db.Database
        .SqlQuery<int>($"SELECT COUNT(*) AS Value FROM sys.dm_exec_requests WHERE blocking_session_id = @@SPID").SingleAsync(Token) > 0;
}
