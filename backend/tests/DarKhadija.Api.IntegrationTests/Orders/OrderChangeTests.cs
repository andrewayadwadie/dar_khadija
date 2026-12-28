using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T043 (011, US3, FR-006, FR-007, FR-007a, FR-009a): what the staff do to an order.</summary>
public sealed class OrderChangeTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>Without the outbox job: it changes how a WhatsApp message of the order went, at a moment of its own.</summary>
    public async ValueTask InitializeAsync() =>
        _shop = await OrderSetup.StartAsync(backing, services: services => services.WithoutOutboxJob());

    public async ValueTask DisposeAsync()
    {
        await _shop.AssertStockEqualsMovementsAsync();
        await _shop.DisposeAsync();
    }

    [Fact]
    public async Task Every_step_is_kept_with_who_took_it_and_when()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 2));
        var number = await buyer.OrderAsync(_shop);
        await _shop.Api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        var staff = await _shop.Api.SignInAsync("staff@example.com");
        var name = (await _shop.Api.FindAdminAsync("staff@example.com")).FullName;
        var desk = await OrderDesk.OpenAsync(_shop, number, staff);
        _shop.Storefront.Clear();

        foreach (var (step, next) in new[]
                 {
                     (OrderStatus.Confirmed, "Preparing Cancelled"), (OrderStatus.Preparing, "Shipped Cancelled"),
                     (OrderStatus.Shipped, "Delivered"), (OrderStatus.Delivered, ""),
                 })
        {
            _shop.Api.Clock.Advance(TimeSpan.FromMinutes(1));
            var before = desk.Version;

            (await desk.MoveAsync(step, note: $"Note on {step}")).Ok();

            Assert.Equal((step.ToString(), next), (
                desk.Status, string.Join(' ', desk.Shown.GetProperty("allowedStatuses").EnumerateArray().Select(status => status.GetString()))));
            Assert.NotEqual(before, desk.Version);
            Assert.Equal(step < OrderStatus.Shipped, desk.Shown.GetProperty("canCorrectDelivery").GetBoolean());
            var entry = desk.Shown.GetProperty("history").EnumerateArray().Last();
            Assert.Equal(("StatusChanged", step.ToString(), "Admin", name, $"Note on {step}", _shop.Api.Clock.UtcNow), (
                Text(entry, "kind"), Text(entry, "toStatus"), Text(entry, "actorType"), Text(entry, "adminName"), Text(entry, "note"),
                entry.GetProperty("createdAt").GetDateTime()));
            Assert.True(JsonElement.DeepEquals(desk.Shown, (await staff.GetAsync($"/orders/{desk.Id}")).Ok().Json));
        }

        Assert.Equal(6, await _shop.StockAsync(dress));
        Assert.Empty(_shop.Storefront.Tags);
        var hers = (await buyer.Shopper.SendAsync(HttpMethod.Get, $"/me/orders/{number}?lang=en")).Ok();
        Assert.Equal(5, hers.Json.GetProperty("timeline").GetArrayLength());
        Assert.DoesNotContain("Note on", hers.Body, StringComparison.Ordinal);

        (await desk.MoveAsync(OrderStatus.Cancelled, CancelReason.NoAnswer)).Refused(HttpStatusCode.Conflict, "ORDER_STATUS_INVALID");
    }

    [Fact]
    public async Task Cancelling_puts_every_piece_back_under_the_admins_name()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(40);
        var (few, scarf) = await _shop.Catalog.StockedAsync(1, "Silk scarf");
        var number = await (await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 2), (scarf, 1))).OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        await desk.ReachAsync(OrderStatus.Preparing);
        _shop.Storefront.Clear();

        // Nothing of this changes the order, so its version stays.
        (await desk.MoveAsync(OrderStatus.Cancelled)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await desk.MoveAsync(OrderStatus.Cancelled, CancelReason.ChangedMind)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await desk.MoveAsync(OrderStatus.Cancelled, CancelReason.NoAnswer, new string('a', 301))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await desk.MoveAsync((OrderStatus)99)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await desk.MoveAsync(OrderStatus.Delivered)).Refused(HttpStatusCode.Conflict, "ORDER_STATUS_INVALID");
        (await desk.MoveAsync(OrderStatus.Returned)).Refused(HttpStatusCode.Conflict, "ORDER_STATUS_INVALID");
        (await desk.ReturnAsync([(await desk.ItemAsync(_shop, dress), true)])).Refused(HttpStatusCode.Conflict, "ORDER_STATUS_INVALID");
        Assert.Equal((38, 0), (await _shop.StockAsync(dress), await _shop.StockAsync(scarf)));

        (await desk.MoveAsync(OrderStatus.Cancelled, CancelReason.OutOfStock, "The last one is stained")).Ok();

        Assert.Equal(("Cancelled", "OutOfStock", 0m), (desk.Status, Text(desk.Shown, "cancelReason"), desk.AmountToCollect));
        Assert.Equal((40, 1), (await _shop.StockAsync(dress), await _shop.StockAsync(scarf)));
        Assert.Equal(["best-sellers", "catalog", $"product:{few}"], _shop.Storefront.Tags.Order()); // From 38 to 40 dresses nobody sees.
        Assert.Equal([(dress, 2), (scarf, 1)], await MovementsAsync(desk.Id, StockReason.OrderCancel));
    }

    [Fact]
    public async Task Whole_lines_come_back_with_or_without_going_on_sale_again()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(40);
        var (few, scarf) = await _shop.Catalog.StockedAsync(1, "Silk scarf");
        var (_, belt) = await _shop.Catalog.StockedAsync(40, "Belt");
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 2), (scarf, 1), (belt, 1));
        var number = await buyer.OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        await desk.ReachAsync(OrderStatus.Shipped);
        var (dresses, scarves, belts) = (
            await desk.ItemAsync(_shop, dress), await desk.ItemAsync(_shop, scarf), await desk.ItemAsync(_shop, belt));
        _shop.Storefront.Clear();

        (await desk.ReturnAsync([])).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await desk.ReturnAsync([(scarves, true), (scarves, false)])).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await desk.ReturnAsync([(scarves, true), (999_999, true)])).Refused(HttpStatusCode.Conflict, "ORDER_LINE_NOT_RETURNABLE");
        Assert.Equal(0, await _shop.StockAsync(scarf));

        (await desk.ReturnAsync([(scarves, true)], "Too small")).Ok();

        Assert.Equal(("Delivered", 4 * 1200m + 50 - 1200), (desk.Status, desk.AmountToCollect));
        Assert.Equal((4 * 1200m + 50, 50m), (desk.Shown.GetProperty("total").GetDecimal(), desk.Shown.GetProperty("shippingFee").GetDecimal()));
        var entry = desk.Shown.GetProperty("history").EnumerateArray().Last();
        Assert.Equal(("LinesReturned", "Shipped", "Delivered", "Too small"), (
            Text(entry, "kind"), Text(entry, "fromStatus"), Text(entry, "toStatus"), Text(entry, "note")));
        Assert.Equal(1, await _shop.StockAsync(scarf));
        Assert.Equal(["best-sellers", "catalog", $"product:{few}"], _shop.Storefront.Tags.Order());
        _shop.Storefront.Clear();
        (await desk.ReturnAsync([(scarves, true)])).Refused(HttpStatusCode.Conflict, "ORDER_LINE_NOT_RETURNABLE");

        // She sees the same on her order, without the note.
        var hers = (await buyer.Shopper.SendAsync(HttpMethod.Get, $"/me/orders/{number}?lang=en")).Ok();
        Assert.Equal((3650m, "Silk scarf"), (
            hers.Json.GetProperty("amountToCollect").GetDecimal(),
            Text(Assert.Single(hers.Json.GetProperty("items").EnumerateArray(), item => item.GetProperty("returned").GetBoolean()), "name")));
        Assert.Equal("Delivered", Text(hers.Json.GetProperty("timeline").EnumerateArray().Last(), "status"));
        Assert.DoesNotContain("Too small", hers.Body, StringComparison.Ordinal);

        // Worn dresses are not sold again.
        (await desk.ReturnAsync([(dresses, false), (belts, true)])).Ok();

        Assert.Equal(("Returned", 0m), (desk.Status, desk.AmountToCollect));
        Assert.Equal((38, 40), (await _shop.StockAsync(dress), await _shop.StockAsync(belt)));
        Assert.Equal([(scarf, 1), (belt, 1)], await MovementsAsync(desk.Id, StockReason.Return));
        Assert.Equal(
            new Dictionary<int, bool> { [dresses] = false, [scarves] = true, [belts] = true },
            desk.Shown.GetProperty("items").EnumerateArray().ToDictionary(CatalogSetup.Id, item => item.GetProperty("restocked").GetBoolean()));
        Assert.Empty(_shop.Storefront.Tags);
        (await desk.ReturnAsync([(dresses, true)])).Refused(HttpStatusCode.Conflict, "ORDER_STATUS_INVALID");
    }

    [Fact]
    public async Task A_line_comes_back_also_when_its_product_or_customer_is_gone()
    {
        var (archived, dress) = await _shop.Catalog.StockedAsync(8);
        var (deleted, scarf) = await _shop.Catalog.StockedAsync(8, "Silk scarf");
        var (_, belt) = await _shop.Catalog.StockedAsync(8, "Belt");
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1), (scarf, 2), (belt, 1));
        var number = await buyer.OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        await desk.ReachAsync(OrderStatus.Delivered);
        (await _shop.Owner.PostAsync($"/products/{archived}/archive")).Ok();
        (await _shop.Owner.DeleteAsync($"/products/{deleted}")).Ok();
        await _shop.EraseAsync(number);
        (await desk.ReadAsync()).Ok();

        (await desk.ReturnAsync([(await desk.ItemAsync(_shop, dress), true), (await desk.ItemAsync(_shop, scarf), true)], "Both came back")).Ok();

        Assert.Equal(("Delivered", 1250m), (desk.Status, desk.AmountToCollect));
        Assert.Equal("Both came back", Text(desk.Shown.GetProperty("history").EnumerateArray().Last(), "note"));
        Assert.Equal((8, 8, 7), (await _shop.StockAsync(dress), await _shop.StockAsync(scarf), await _shop.StockAsync(belt)));
        (await desk.NoteAsync("Refunded by hand")).Ok();
        Assert.Equal("Refunded by hand", Text(desk.Shown, "adminNote"));
    }

    [Fact]
    public async Task Another_governorate_is_quoted_first_and_then_saved_for_that_total()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1));
        var number = await buyer.OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        (await desk.MoveAsync(OrderStatus.Confirmed)).Ok();

        Assert.Equal((70m, 1270m), QuoteOf(await desk.QuoteAsync(_shop.Giza)));
        Assert.Equal((50m, 1250m), QuoteOf(await desk.QuoteAsync(_shop.Cairo)));
        (await desk.QuoteAsync(_shop.Alexandria)).Refused(HttpStatusCode.Conflict, "GOVERNORATE_NOT_SERVED");
        (await desk.QuoteAsync(999)).Refused(HttpStatusCode.Conflict, "GOVERNORATE_NOT_SERVED");
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Alexandria), 1250)).Refused(HttpStatusCode.Conflict, "GOVERNORATE_NOT_SERVED");
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Giza), 1270, recipientName: "أ")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Giza), 1270, recipientPhone: "0223456789")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await desk.CorrectAsync(new { governorateId = _shop.Giza, city = "", street = "", building = "" }, 1270))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        // The Owner raises the fee while the drawer is open.
        await _shop.ChangeSettingsAsync(fee: 60);
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Giza), 1270)).Refused(HttpStatusCode.Conflict, "PRICE_CHANGED");
        Assert.Equal((80m, 1280m), QuoteOf(await desk.QuoteAsync(_shop.Giza)));
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Giza), 1280, "هبة إبراهيم", "01155555555")).Ok();

        Assert.Equal((80m, 1280m, 1280m), (
            desk.Shown.GetProperty("shippingFee").GetDecimal(), desk.Shown.GetProperty("total").GetDecimal(), desk.AmountToCollect));
        var delivery = desk.Shown.GetProperty("delivery");
        Assert.Equal(("هبة إبراهيم", "+201155555555", true, "Giza", "الجيزة"), (
            Text(delivery, "recipientName"), Text(delivery, "recipientPhone"), delivery.GetProperty("hasOtherRecipient").GetBoolean(),
            Text(delivery, "governorateNameEn"), Text(delivery, "governorateNameAr")));
        var entry = desk.Shown.GetProperty("history").EnumerateArray().Last();
        Assert.Equal("DeliveryCorrected", Text(entry, "kind"));
        Assert.Equal(["recipientName", "recipientPhone", "governorateId"], entry.GetProperty("changedFields").EnumerateArray().Select(field => field.GetString()));

        // Free delivery is today's rule too, and more than the shop's maximum is not refused any more.
        await _shop.ChangeSettingsAsync(freeFrom: 1200, maxOrderTotal: 100);
        Assert.Equal((0m, 1200m), QuoteOf(await desk.QuoteAsync(_shop.Cairo)));
        (await desk.CorrectAsync(_shop.TypedAddress(), 1200)).Ok();
        Assert.Equal((0m, 1200m), (desk.Shown.GetProperty("shippingFee").GetDecimal(), desk.AmountToCollect));

        var hers = (await buyer.Shopper.SendAsync(HttpMethod.Get, $"/me/orders/{number}?lang=en")).Ok().Json;
        Assert.Equal((1200m, "Cairo"), (hers.GetProperty("total").GetDecimal(), Text(hers.GetProperty("delivery"), "governorate")));
        Assert.Equal(2, hers.GetProperty("timeline").GetArrayLength()); // A correction is no status.
    }

    [Fact]
    public async Task The_orders_own_governorate_keeps_its_fee_after_it_was_switched_off()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1));
        var toGiza = buyer with { AddressId = await _shop.AddressAsync(buyer.Shopper, _shop.Giza) };
        var number = (await toGiza.PlaceAsync(await buyer.SeenAsync(_shop.Giza))).Created().Text("orderNumber")!;
        var desk = await OrderDesk.OpenAsync(_shop, number);
        await _shop.ChangeSettingsAsync(fee: 200, toGiza: false);

        Assert.Equal((70m, 1270m), QuoteOf(await desk.QuoteAsync(_shop.Giza)));
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Giza), 1270, "هبة إبراهيم", "01155555555")).Ok();
        Assert.Equal(1270m, desk.AmountToCollect);

        // The new recipient is found, the customer still is, and once she has another recipient the first is not.
        Assert.Equal((1, 1), (await CountAsync("هبه ابراهيم"), await CountAsync("mona")));
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Giza), 1270, "سلمى", "01255555555")).Ok();
        Assert.Equal((0, 1, 0, 1), (await CountAsync("هبه"), await CountAsync("سلمي"), await CountAsync("01155555555"), await CountAsync("01255555555")));

        // Nothing changed, so nothing is written down.
        var steps = desk.Shown.GetProperty("history").GetArrayLength();
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Giza), 1270, "سلمى", "01255555555")).Ok();
        Assert.Equal(steps, desk.Shown.GetProperty("history").GetArrayLength());

        await desk.ReachAsync(OrderStatus.Shipped);
        (await desk.QuoteAsync(_shop.Cairo)).Refused(HttpStatusCode.Conflict, "ORDER_DELIVERY_LOCKED");
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Giza), 1270)).Refused(HttpStatusCode.Conflict, "ORDER_DELIVERY_LOCKED");
    }

    [Fact]
    public async Task A_change_on_an_old_version_is_refused_and_changes_nothing()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var number = await (await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1))).OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        var old = desk.Version;
        (await desk.NoteAsync("A colleague was faster")).Ok();
        var item = await desk.ItemAsync(_shop, dress);

        Dictionary<string, Func<OrderDesk, string, Task<Answer>>> changes = new()
        {
            ["status"] = (order, version) => order.MoveAsync(OrderStatus.Confirmed, version: version),
            ["cancel"] = (order, version) => order.MoveAsync(OrderStatus.Cancelled, CancelReason.NoAnswer, version: version),
            ["returns"] = (order, version) => order.ReturnAsync([(item, true)], version: version),
            ["delivery"] = (order, version) => order.CorrectAsync(_shop.TypedAddress(), 1250, "Someone Else", version: version),
            ["note"] = (order, version) => order.NoteAsync("Slower", version),
        };
        var missing = new OrderDesk(_shop.Owner, 999_999);
        foreach (var (name, change) in changes)
        {
            Assert.Equal((name, "CONCURRENCY_CONFLICT"), (name, (await change(desk, old)).Code));
            Assert.Equal((name, "VALIDATION_FAILED"), (name, (await change(desk, "yesterday")).Code));
            Assert.Equal((name, "ORDER_NOT_FOUND"), (name, (await change(missing, old)).Code));
        }

        (await missing.QuoteAsync(_shop.Cairo)).Refused(HttpStatusCode.NotFound, "ORDER_NOT_FOUND");
        foreach (var (method, path) in new[]
                 {
                     (HttpMethod.Patch, "status"), (HttpMethod.Post, "returns"), (HttpMethod.Put, "delivery"), (HttpMethod.Put, "note"),
                 })
        {
            Assert.Equal((path, HttpStatusCode.BadRequest), (path, (await _shop.Owner.SendAsync(method, $"/orders/{desk.Id}/{path}")).Status));
            Assert.Equal((path, HttpStatusCode.BadRequest), (path, (await _shop.Owner.SendAsync(method, $"/orders/{desk.Id}/{path}", new { })).Status));
        }

        var before = desk.Shown;
        (await desk.ReadAsync()).Ok();
        Assert.True(JsonElement.DeepEquals(before, desk.Shown));
        Assert.Equal(7, await _shop.StockAsync(dress));
    }

    [Fact]
    public async Task Her_cancelling_and_an_admin_confirming_take_turns()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        await _shop.ChangeSettingsAsync(maxOpenOrders: 20);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile);
        for (var round = 0; round < 4; round++)
        {
            (await buyer.Shopper.AddAsync(dress)).Ok();
            var number = await buyer.OrderAsync(_shop);
            var stock = await _shop.StockAsync(dress);
            var (desk, colleague) = (await OrderDesk.OpenAsync(_shop, number), await OrderDesk.OpenAsync(_shop, number));

            var answers = await Task.WhenAll(
                Task.Run(() => buyer.Shopper.SendAsync(HttpMethod.Post, $"/me/orders/{number}/cancel?lang=en", new { reason = "ChangedMind" })),
                Task.Run(() => desk.MoveAsync(OrderStatus.Confirmed)),
                Task.Run(() => colleague.MoveAsync(OrderStatus.Confirmed)));

            Assert.Single(answers, answer => answer.Status == HttpStatusCode.OK);
            var cancelled = answers[0].Status == HttpStatusCode.OK;
            Assert.Equal(cancelled ? null : "ORDER_NOT_CANCELLABLE", answers[0].Code);
            Assert.All(answers[1..].Where(answer => answer.Status != HttpStatusCode.OK),
                answer => answer.Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT"));
            Assert.Equal(stock + (cancelled ? 1 : 0), await _shop.StockAsync(dress));
            Assert.Equal(2, (await _shop.OrdersAsync())[^1].History.Count);
        }
    }

    [Fact]
    public async Task What_the_staff_write_stays_in_the_dashboard_and_out_of_logs_and_audit()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1));
        var number = await buyer.OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        var entries = (await _shop.Api.AuditAsync()).Count;

        (await desk.NoteAsync(new string('a', 1001))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await desk.NoteAsync("Her sister Hoda answers\r\nafter six")).Ok();
        Assert.Equal("Her sister Hoda answers\nafter six", Text(desk.Shown, "adminNote"));
        (await desk.CorrectAsync(
            new { governorateId = _shop.Cairo, city = "Maadi", street = "Road Nine", building = "7", extraPhone = "01266666666" },
            1250, "Hoda Kamal", "01155555555")).Ok();
        (await desk.MoveAsync(OrderStatus.Confirmed, note: "Hoda confirmed")).Ok();
        (await desk.NoteAsync(null)).Ok();
        Assert.Null(Text(desk.Shown, "adminNote"));

        var added = (await _shop.Api.AuditAsync())[entries..];
        Assert.Equal(4, added.Count(entry => entry.EntityType == nameof(Order) && entry.AdminUserId is not null));
        Assert.Contains(added, entry => entry.ChangesJson!.Contains("\"street\"", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(added, entry => entry.ChangesJson!.Contains("\"adminNote\"", StringComparison.OrdinalIgnoreCase));
        string[] personal = ["Hoda", "Maadi", "Road Nine", "1155555555", "1266666666", OrderSetup.Street, CustomerSignIn.Name, "1012345678"];
        var hers = (await buyer.Shopper.SendAsync(HttpMethod.Get, $"/me/orders/{number}?lang=en")).Ok().Body;
        Assert.DoesNotContain("confirmed", hers.Replace("\"Confirmed\"", "", StringComparison.Ordinal), StringComparison.OrdinalIgnoreCase);
        Assert.All(personal, secret =>
        {
            Assert.DoesNotContain(added, entry => entry.ChangesJson!.Contains(secret, StringComparison.OrdinalIgnoreCase));
            Assert.DoesNotContain(_shop.Logs.Everything(), line => line.Contains(secret, StringComparison.OrdinalIgnoreCase));
        });
    }

    [Fact]
    public async Task Changing_an_order_needs_more_than_seeing_it()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var number = await (await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1))).OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        var item = await desk.ItemAsync(_shop, dress);
        Func<OrderDesk, Task<Answer>>[] changes =
        [
            order => order.MoveAsync(OrderStatus.Confirmed, version: desk.Version),
            order => order.ReturnAsync([(item, true)], version: desk.Version),
            order => order.CorrectAsync(_shop.TypedAddress(), 1250, version: desk.Version),
            order => order.NoteAsync("Hello", desk.Version),
        ];

        await using var api = await AdminApi.StartAsync(backing, services: services => OnlyPermissions.Use(services, Permissions.OrdersRead));
        foreach (var change in changes)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await change(new OrderDesk(_shop.Api.NewBrowser(), desk.Id))).Status);
            Assert.Equal(HttpStatusCode.Forbidden, (await change(new OrderDesk(api.NewBrowser(), desk.Id))).Status);
        }

        (await api.NewBrowser().GetAsync("/orders/counts")).Ok();

        // Everyone who works with orders may do all of it.
        foreach (var role in Enum.GetValues<AdminRole>().Where(role => role != AdminRole.Owner))
        {
            await _shop.Api.AddAdminAsync($"{role}@example.com", role);
            var colleague = await OrderDesk.OpenAsync(_shop, number, await _shop.Api.SignInAsync($"{role}@example.com"));
            (await colleague.NoteAsync($"From {role}")).Ok();
        }
    }

    private async Task<int> CountAsync(string q) =>
        (await _shop.Owner.PostAsync("/orders/search", new { q })).Ok().Json.GetProperty("total").GetInt32();

    /// <summary>What went back into stock for this order, each under the Owner's name.</summary>
    private async Task<IEnumerable<(int Variant, int Change)>> MovementsAsync(int orderId, StockReason reason)
    {
        var owner = (await _shop.Api.FindAdminAsync(AdminApi.OwnerEmail)).Id;
        var moved = await _shop.Api.WithDbAsync(db => db.StockMovements.AsNoTracking()
            .Where(movement => movement.OrderId == orderId && movement.Reason == reason).OrderBy(movement => movement.VariantId).ToListAsync(Token));
        Assert.All(moved, movement => Assert.Equal(owner, movement.AdminUserId));
        return moved.Select(movement => (movement.VariantId, movement.Change));
    }

    private static (decimal Fee, decimal Total) QuoteOf(Answer quote) =>
        (quote.Ok().Json.GetProperty("shippingFee").GetDecimal(), quote.Json.GetProperty("total").GetDecimal());

    private static string? Text(JsonElement of, string name) => of.GetProperty(name).GetString();
}
