using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T042 (011, US3, FR-009, FR-009b): the staff find an order by what they are told on the phone.</summary>
public sealed class OrderSearchTests(Backing backing) : IAsyncLifetime
{
    private static readonly string[] AddressFields = ["city", "area", "street", "building", "floor", "apartment", "landmark", "extraPhone"];

    private OrderSetup _shop = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => _shop = await OrderSetup.StartAsync(backing);

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task An_order_is_found_however_its_number_phone_or_names_are_typed()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var fatma = await BuyerAsync("01012345678", "فاطمة أحمد", dress);
        var hers = await fatma.OrderAsync(_shop);
        var mona = await BuyerAsync("01234567890", "منى السيد", dress);
        var gift = (await mona.PlaceAsync(
            await mona.SeenAsync(_shop.Cairo), recipient: new { name = "هبة إبراهيم", phone = "01155555555" })).Created().Text("orderNumber")!;

        string[] forHers =
        [
            hers, hers[3..], hers.ToLowerInvariant(), $" {hers} ", hers.Replace("-", "", StringComparison.Ordinal),
            hers.Replace('-', ' '), InArabicDigits(hers[3..]), // The number, with and without DK-.
            "01012345678", "+201012345678", "00201012345678", "201012345678", "1012345678", "0101 234 5678", "0101-234-5678",
            InArabicDigits("01012345678"),
            "فاطمة أحمد", "فاطمه احمد", "فاطمه", "أحمد فاطمة", "فاط",
        ];
        string[] forTheGift =
        [
            gift, "01155555555", "01234567890", // Hers who gets it, and hers who pays.
            "هبة", "هبه ابراهيم", "إبراهيم", "منى", "مني السيد", "هبة منى",
        ];
        string[] forNone = ["01099999999", "99", "nobody", "فاطمة هبة", "%", "_", "[a-z]", "'; DROP TABLE Orders --"];
        Assert.All(await FindAsync(forHers), found => Assert.Equal((found.Typed, hers), (found.Typed, found.Numbers)));
        Assert.All(await FindAsync(forTheGift), found => Assert.Equal((found.Typed, gift), (found.Typed, found.Numbers)));
        Assert.All(await FindAsync(forNone), found => Assert.Equal((found.Typed, ""), (found.Typed, found.Numbers)));
        Assert.Equal([gift, hers], await SearchAsync(new { q = hers[..9] })); // Every order of that day.
        Assert.Equal([gift, hers], await SearchAsync(new { q = "  " }));

        var row = (await _shop.Owner.PostAsync("/orders/search", new { q = gift })).Ok().Json.GetProperty("items")[0];
        Assert.Equal(
            [
                "id", "number", "status", "isLate", "placedAt", "customerName", "recipientName", "recipientPhone",
                "governorateNameAr", "governorateNameEn", "total", "customer",
            ],
            row.EnumerateObject().Select(field => field.Name));
        Assert.Equal(("منى السيد", "هبة إبراهيم", "+201155555555", "Cairo", 1250m), (
            row.GetProperty("customerName").GetString(), row.GetProperty("recipientName").GetString(),
            row.GetProperty("recipientPhone").GetString(), row.GetProperty("governorateNameEn").GetString(),
            row.GetProperty("total").GetDecimal()));

        // Who was looked for is nobody else's business.
        string[] typed = [.. forHers, .. forTheGift, "nobody", "DROP TABLE"];
        var logs = _shop.Logs.Everything();
        Assert.NotEmpty(logs);
        Assert.All(typed.Select(text => text.Trim()), text => Assert.DoesNotContain(logs, line => line.Contains(text, StringComparison.OrdinalIgnoreCase)));
    }

    [Fact]
    public async Task Orders_are_filtered_by_status_lateness_day_in_Cairo_and_governorate()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(40);
        await _shop.ChangeSettingsAsync(maxOpenOrders: 20);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile);
        var now = _shop.Api.Clock.UtcNow; // 15 December, 10:30 in Cairo.
        async Task<string> OrderAsync(DateTime placedAt, OrderStatus status = OrderStatus.Pending, bool toGiza = false)
        {
            (await buyer.Shopper.AddAsync(dress)).Ok();
            var number = toGiza
                ? (await (buyer with { AddressId = await _shop.AddressAsync(buyer.Shopper, _shop.Giza) })
                    .PlaceAsync(await buyer.SeenAsync(_shop.Giza))).Created().Text("orderNumber")!
                : await buyer.OrderAsync(_shop);
            await _shop.Api.WithDbAsync(db => db.Orders.Where(order => order.Number == number)
                .ExecuteUpdateAsync(set => set.SetProperty(order => order.PlacedAt, placedAt), Token));
            for (var step = OrderStatus.Confirmed; step <= status; step++)
            {
                await _shop.MoveAsync(number, step);
            }

            return number;
        }

        var tenth = await OrderAsync(new DateTime(2026, 12, 10, 21, 59, 59, DateTimeKind.Utc), OrderStatus.Delivered); // 23:59:59
        var eleventh = await OrderAsync(new DateTime(2026, 12, 10, 22, 0, 0, DateTimeKind.Utc), OrderStatus.Shipped); // Midnight.
        var late = await OrderAsync(now.AddHours(-24).AddSeconds(-1));
        var inTime = await OrderAsync(now.AddHours(-24));
        var toGiza = await OrderAsync(now.AddHours(-1), OrderStatus.Confirmed, toGiza: true);

        Assert.Equal([toGiza, inTime, late, eleventh, tenth], await SearchAsync(new { }));
        Assert.Equal([inTime, late], await SearchAsync(new { status = "Pending" }));
        Assert.Equal([late], await SearchAsync(new { late = true }));
        Assert.Equal([inTime, late], await SearchAsync(new { status = "Pending", late = false }));
        Assert.Empty(await SearchAsync(new { status = "Confirmed", late = true }));
        Assert.Equal([tenth], await SearchAsync(new { from = "2026-12-10", to = "2026-12-10" }));
        Assert.Equal([eleventh], await SearchAsync(new { from = "2026-12-11", to = "2026-12-11" }));
        Assert.Equal([toGiza, inTime, late, eleventh], await SearchAsync(new { from = "2026-12-11" }));
        Assert.Equal([eleventh, tenth], await SearchAsync(new { to = "2026-12-11" }));
        Assert.Equal([toGiza], await SearchAsync(new { governorateId = _shop.Giza }));
        Assert.Equal([toGiza], await SearchAsync(new { governorateId = _shop.Giza, status = "Confirmed", q = "mona", from = "2026-12-15" }));

        var second = (await _shop.Owner.PostAsync("/orders/search", new { page = 2, pageSize = 2 })).Ok();
        Assert.Equal([late, eleventh], NumbersOf(second));
        Assert.Equal(("no-store", 2, 2, 5), (
            second.CacheControl, second.Json.GetProperty("page").GetInt32(), second.Json.GetProperty("pageSize").GetInt32(),
            second.Json.GetProperty("total").GetInt32()));
        Assert.Equal([true, false], second.Json.GetProperty("items").EnumerateArray().Select(row => row.GetProperty("isLate").GetBoolean()));

        foreach (var wrong in new object[]
                 {
                     new { page = 0 }, new { pageSize = 101 }, new { status = 99 }, new { governorateId = 0 },
                     new { q = new string('a', 101) }, new { from = "0001-01-01" }, new { to = "9999-12-31" },
                 })
        {
            (await _shop.Owner.PostAsync("/orders/search", wrong)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        }

        var counts = (await _shop.Owner.GetAsync("/orders/counts")).Ok();
        Assert.Equal("no-store", counts.CacheControl);
        Assert.Equal(
            ["Pending 2", "Confirmed 1", "Preparing 0", "Shipped 1", "Delivered 1", "Cancelled 0", "Returned 0"],
            counts.Json.GetProperty("byStatus").EnumerateObject().Select(count => $"{count.Name} {count.Value.GetInt32()}"));
        Assert.Equal((1, (await _shop.OrdersAsync())[^1].Id), (
            counts.Json.GetProperty("late").GetInt32(), counts.Json.GetProperty("newestId").GetInt32()));
    }

    [Fact]
    public async Task An_order_shows_everything_the_staff_need()
    {
        var empty = (await _shop.Owner.GetAsync("/orders/counts")).Ok().Json;
        Assert.Equal((0, JsonValueKind.Null), (empty.GetProperty("late").GetInt32(), empty.GetProperty("newestId").ValueKind));
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 2));
        var number = (await buyer.PlaceAsync(await buyer.SeenAsync(_shop.Cairo), note: "Call first")).Created().Text("orderNumber")!;

        var order = (await OrderDesk.OpenAsync(_shop, number)).Shown;

        Assert.Equal((number, "Pending", false, true), (
            order.GetProperty("number").GetString(), order.GetProperty("status").GetString(), order.GetProperty("isLate").GetBoolean(),
            order.GetProperty("canCorrectDelivery").GetBoolean()));
        Assert.Equal(["Confirmed", "Cancelled"], order.GetProperty("allowedStatuses").EnumerateArray().Select(status => status.GetString()));
        Assert.Equal((2400m, 50m, 2450m, 2450m), (
            order.GetProperty("subtotal").GetDecimal(), order.GetProperty("shippingFee").GetDecimal(),
            order.GetProperty("total").GetDecimal(), order.GetProperty("amountToCollect").GetDecimal()));
        Assert.Equal((CustomerSignIn.Name, "+201012345678"), (
            order.GetProperty("customer").GetProperty("name").GetString(), order.GetProperty("customer").GetProperty("phone").GetString()));
        Assert.Equal(("Call first", null), (order.GetProperty("customerNote").GetString(), order.GetProperty("adminNote").GetString()));
        var delivery = order.GetProperty("delivery");
        Assert.Equal((CustomerSignIn.Name, "+201012345678", false, _shop.Cairo, "القاهرة", "Cairo"), (
            delivery.GetProperty("recipientName").GetString(), delivery.GetProperty("recipientPhone").GetString(),
            delivery.GetProperty("hasOtherRecipient").GetBoolean(), delivery.GetProperty("governorateId").GetInt32(),
            delivery.GetProperty("governorateNameAr").GetString(), delivery.GetProperty("governorateNameEn").GetString()));
        Assert.Equal(
            ["Downtown", "Garden City", OrderSetup.Street, "12", "4", "9", "By the mosque", "+201198765432"],
            AddressFields.Select(field => delivery.GetProperty(field).GetString()));
        var item = Assert.Single(order.GetProperty("items").EnumerateArray());
        Assert.Equal(("Evening dress", 2, 1200m, 2400m, JsonValueKind.Null, false), (
            item.GetProperty("productNameEn").GetString(), item.GetProperty("quantity").GetInt32(),
            item.GetProperty("unitPrice").GetDecimal(), item.GetProperty("lineTotal").GetDecimal(),
            item.GetProperty("returnedAt").ValueKind, item.GetProperty("restocked").GetBoolean()));
        Assert.StartsWith(AdminApi.ImagesAddress, item.GetProperty("imageUrl").GetString(), StringComparison.Ordinal);
        var placed = Assert.Single(order.GetProperty("history").EnumerateArray());
        Assert.Equal(("Placed", "Pending", "Customer", null), (
            placed.GetProperty("kind").GetString(), placed.GetProperty("toStatus").GetString(),
            placed.GetProperty("actorType").GetString(), placed.GetProperty("adminName").GetString()));

        (await _shop.Owner.GetAsync("/orders/999999")).Refused(HttpStatusCode.NotFound, "ORDER_NOT_FOUND");
    }

    [Fact]
    public async Task An_order_of_a_deleted_customer_is_found_by_its_number_only()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1));
        var number = await buyer.OrderAsync(_shop);
        await _shop.MoveAsync(number, OrderStatus.Cancelled, CancelReason.NoAnswer);
        await _shop.EraseAsync(number);

        Assert.Equal([number], await SearchAsync(new { q = number }));
        Assert.Empty(await SearchAsync(new { q = "Mona" }));
        Assert.Empty(await SearchAsync(new { q = CustomerSignIn.Mobile }));
        var row = (await _shop.Owner.PostAsync("/orders/search", new { })).Ok().Json.GetProperty("items")[0];
        var order = (await OrderDesk.OpenAsync(_shop, number)).Shown;
        Assert.Equal((null, null, null), (
            row.GetProperty("customerName").GetString(), row.GetProperty("recipientName").GetString(), row.GetProperty("recipientPhone").GetString()));
        Assert.Equal((JsonValueKind.Null, JsonValueKind.String, "Cairo"), (
            order.GetProperty("customer").ValueKind, order.GetProperty("erasedAt").ValueKind,
            order.GetProperty("delivery").GetProperty("governorateNameEn").GetString()));
    }

    [Fact]
    public async Task Orders_are_read_only_by_admins_who_may()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var number = await (await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1))).OrderAsync(_shop);
        var id = (await OrderDesk.OpenAsync(_shop, number)).Id;
        await using var api = await AdminApi.StartAsync(backing, services: services => OnlyPermissions.Use(services, Permissions.CatalogRead));

        foreach (var read in new Func<Browser, Task<Answer>>[]
                 {
                     admin => admin.PostAsync("/orders/search", new { }),
                     admin => admin.GetAsync("/orders/counts"),
                     admin => admin.GetAsync($"/orders/{id}"),
                     admin => admin.GetAsync($"/orders/{id}/delivery-quote?governorateId={_shop.Giza}"),
                 })
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await read(_shop.Api.NewBrowser())).Status);
            Assert.Equal(HttpStatusCode.Forbidden, (await read(api.NewBrowser())).Status);
        }
    }

    private async Task<Buyer> BuyerAsync(string phone, string name, int variant)
    {
        var shopper = await _shop.SignedInAsync(phone, name: name);
        (await shopper.AddAsync(variant)).Ok();
        return new Buyer(shopper, await _shop.AddressAsync(shopper));
    }

    private async Task<List<(string Typed, string Numbers)>> FindAsync(string[] typed)
    {
        List<(string, string)> found = [];
        foreach (var q in typed)
        {
            found.Add((q, string.Join(' ', await SearchAsync(new { q }))));
        }

        return found;
    }

    private async Task<string?[]> SearchAsync(object filter) => NumbersOf((await _shop.Owner.PostAsync("/orders/search", filter)).Ok());

    private static string?[] NumbersOf(Answer list) =>
        [.. list.Json.GetProperty("items").EnumerateArray().Select(order => order.GetProperty("number").GetString())];

    private static string InArabicDigits(string text) =>
        string.Concat(text.Select(character => char.IsAsciiDigit(character) ? (char)('٠' + (character - '0')) : character));
}
