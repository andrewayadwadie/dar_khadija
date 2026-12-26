using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T029 (015, US2, FR-002, FR-002a): everything about one customer, and what order staff see of it.</summary>
public sealed class CustomerPageTests(Backing backing) : IAsyncLifetime
{
    private const string OtherMobile = "01112345678";

    private OrderSetup _shop = null!;
    private Browser _staff = null!;
    private int _product;
    private int _dress;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, ContactSetup.NoLimits, services => services.WithoutOutboxJob());
        await _shop.ChangeSettingsAsync(maxOpenOrders: 10);
        await _shop.Api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        _staff = await _shop.Api.SignInAsync("staff@example.com");
        (_product, _dress) = await _shop.Catalog.StockedAsync(40);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Order_staff_get_exactly_what_they_need_for_an_order()
    {
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (_dress, 1));
        await _shop.AddressAsync(buyer.Shopper, _shop.Giza);
        await buyer.OrderAsync(_shop);
        var id = await IdAsync(CustomerSignIn.Mobile);

        var shown = (await _staff.GetAsync($"/customers/{id}")).Ok();

        Assert.Equal(["id", "name", "phone", "isBlocked", "openOrders", "addresses"], Fields(shown.Json));
        Assert.Equal((CustomerSignIn.Name, "+201012345678", "False", "1"), (
            shown.Text("name"), shown.Text("phone"), shown.Text("isBlocked"), shown.Text("openOrders")));
        var addresses = shown.Json.GetProperty("addresses").EnumerateArray().ToList();
        Assert.Equal(2, addresses.Count);
        Assert.Equal(
            [
                "id", "label", "governorateNameAr", "governorateNameEn", "city", "area", "street", "building", "floor", "apartment",
                "landmark", "extraPhone", "isDefault",
            ],
            Fields(addresses[0]));
        Assert.Equal([true, false], addresses.Select(address => address.GetProperty("isDefault").GetBoolean()));
        Assert.Equal("Giza", addresses[1].GetProperty("governorateNameEn").GetString());
        Assert.Equal("no-store", shown.CacheControl);

        foreach (var part in new[] { "details", "coupons" })
        {
            (await _staff.GetAsync($"/customers/{id}/{part}")).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        }

        (await _staff.GetAsync($"/reviews?customerId={id}")).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
    }

    [Fact]
    public async Task The_details_have_her_profile_and_what_her_orders_came_to()
    {
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile);
        await NextOrderAsync(buyer, OrderStatus.Pending);
        await NextOrderAsync(buyer, OrderStatus.Delivered);
        await NextOrderAsync(buyer, OrderStatus.Delivered);
        await NextOrderAsync(buyer, OrderStatus.Cancelled);
        var back = await NextOrderAsync(buyer, OrderStatus.Delivered);
        (await back.ReturnAsync([(await back.ItemAsync(_shop, _dress), false)])).Ok();
        var spent = SalesShop.Kept((await _shop.OrdersAsync()).Where(order => order.Status is OrderStatus.Delivered));
        var id = await IdAsync(CustomerSignIn.Mobile);

        var details = (await _shop.Owner.GetAsync($"/customers/{id}/details")).Ok();

        Assert.Equal(
            [
                "email", "gender", "dateOfBirth", "locale", "registeredAt", "lastSignInAt", "orders", "delivered", "cancelled", "returned",
                "totalSpent", "block",
            ],
            Fields(details.Json));
        Assert.Equal((CustomerSignIn.Email, "Female", CustomerSignIn.Birthday, "Ar"), (
            details.Text("email"), details.Text("gender"), details.Text("dateOfBirth"), details.Text("locale")));
        Assert.Equal(("5", "2", "1", "1"), (
            details.Text("orders"), details.Text("delivered"), details.Text("cancelled"), details.Text("returned")));
        Assert.True(spent > 0);
        Assert.Equal(spent, details.Json.GetProperty("totalSpent").GetDecimal());
        Assert.Equal(JsonValueKind.Null, details.Json.GetProperty("block").ValueKind);
        Assert.Equal(1, (await _shop.Owner.GetAsync($"/customers/{id}")).Ok().Json.GetProperty("openOrders").GetInt32());
    }

    [Fact]
    public async Task The_coupons_she_used_the_newest_first_and_none_of_a_cancelled_order()
    {
        var terms = _shop.Api.Terms();
        var eid = await _shop.Api.SaveCouponAsync(terms with { PerCustomerLimit = null }, "EID20");
        var free = await _shop.Api.SaveCouponAsync(terms with { Type = CouponType.FreeShipping, Value = null }, "SHIPFREE");
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile);
        var first = await NextOrderAsync(buyer, OrderStatus.Confirmed, "EID20");
        await NextOrderAsync(buyer, OrderStatus.Pending);
        await NextOrderAsync(buyer, OrderStatus.Cancelled, "EID20");
        var last = await NextOrderAsync(buyer, OrderStatus.Pending, "SHIPFREE");
        var id = await IdAsync(CustomerSignIn.Mobile);

        var coupons = (await _shop.Owner.GetAsync($"/customers/{id}/coupons")).Ok().Json;

        Assert.Equal(2, coupons.GetProperty("total").GetInt32());
        var rows = coupons.GetProperty("items").EnumerateArray().ToList();
        Assert.Equal(["couponId", "code", "orderId", "orderNumber", "placedAt", "status", "discount"], Fields(rows[0]));
        Assert.Equal(
            [(free, "SHIPFREE", last.Id, "Pending", 50m), (eid, "EID20", first.Id, "Confirmed", Assert.Single(
                await _shop.OrdersAsync(), order => order.Id == first.Id).Discount)],
            rows.Select(row => (
                row.GetProperty("couponId").GetInt32(), row.GetProperty("code").GetString()!, row.GetProperty("orderId").GetInt32(),
                row.GetProperty("status").GetString()!, row.GetProperty("discount").GetDecimal())));
        Assert.Equal(1, (await _shop.Owner.GetAsync($"/customers/{id}/coupons?page=2&pageSize=1")).Ok().Json.GetProperty("items").GetArrayLength());
        (await _shop.Owner.GetAsync($"/customers/{id}/coupons?pageSize=101")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task Her_orders_messages_and_reviews_are_found_by_her_id()
    {
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (_dress, 1));
        var number = await buyer.OrderAsync(_shop);
        var other = await _shop.BuyerAsync(OtherMobile, (_dress, 1));
        await other.OrderAsync(_shop);
        (await buyer.Shopper.RateAsync(_product, 5, "Soft and warm")).Ok();
        (await other.Shopper.RateAsync(_product, 2, "Not for me")).Ok();
        (await buyer.Shopper.WriteAsync("With her account", "01555555551")).Ok();
        (await new Shopper(_shop.Api, "10.1.0.8").WriteAsync("As a guest with her phone", CustomerSignIn.Mobile)).Ok();
        (await buyer.Shopper.WriteAsync("Taken for spam", CustomerSignIn.Mobile)).Ok();
        (await other.Shopper.WriteAsync("Somebody else", OtherMobile)).Ok();
        var spam = (await _shop.Api.MessagesAsync()).Single(message => message.Name == "Taken for spam");
        await _shop.Api.HandleAsync(spam.Id, (message, admin) => message.SetStatus(ContactMessageStatus.Spam, admin, _shop.Api.Clock.UtcNow));
        var id = await IdAsync(CustomerSignIn.Mobile);

        // Order staff see the orders and the messages too.
        var order = Assert.Single(await ItemsAsync(_staff, "/orders/search", new { customerId = id }));
        Assert.Equal(number, order.GetProperty("number").GetString());
        Assert.Equal(
            ["As a guest with her phone", "With her account"],
            (await ItemsAsync(_staff, "/messages/search", new { customerId = id })).Select(row => row.GetProperty("name").GetString()!).Order());
        var review = Assert.Single(
            (await _shop.Owner.GetAsync($"/reviews?customerId={id}")).Ok().Json.GetProperty("items").EnumerateArray());
        Assert.Equal("Soft and warm", review.GetProperty("comment").GetString());

        // Together with the other filters, and nothing for an id that nobody has.
        Assert.Empty(await ItemsAsync(_staff, "/orders/search", new { customerId = id, status = "Delivered" }));
        Assert.Empty(await ItemsAsync(_staff, "/orders/search", new { customerId = 999 }));
        Assert.Empty(await ItemsAsync(_staff, "/messages/search", new { customerId = 999 }));
        (await _staff.PostAsync("/orders/search", new { customerId = 0 })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _staff.PostAsync("/messages/search", new { customerId = 0 })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shop.Owner.GetAsync("/reviews?customerId=0")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task An_order_names_its_customer_until_she_deletes_her_account()
    {
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile);
        var desk = await NextOrderAsync(buyer, OrderStatus.Delivered);
        var id = await IdAsync(CustomerSignIn.Mobile);

        async Task<(JsonElement Row, JsonElement Page)> ReadAsync() => (
            Assert.Single(await ItemsAsync(_staff, "/orders/search", new { })).GetProperty("customer"),
            (await _staff.GetAsync($"/orders/{desk.Id}")).Ok().Json.GetProperty("customer"));

        var (row, page) = await ReadAsync();
        Assert.Equal(["id", "isBlocked"], Fields(row));
        Assert.Equal(["id", "name", "phone", "isBlocked"], Fields(page));
        Assert.Equal((id, id), (CatalogSetup.Id(row), CatalogSetup.Id(page)));
        Assert.Equal((false, false), (row.GetProperty("isBlocked").GetBoolean(), page.GetProperty("isBlocked").GetBoolean()));

        await _shop.Api.SaveAsync(db => db.BlockAsync(_shop.Api.Clock.UtcNow));
        (row, page) = await ReadAsync();
        Assert.Equal((true, true), (row.GetProperty("isBlocked").GetBoolean(), page.GetProperty("isBlocked").GetBoolean()));

        await _shop.Api.SaveAsync(async db =>
        {
            foreach (var order in await db.Orders.Include(order => order.History).ToListAsync(Token))
            {
                Assert.True(order.Erase(_shop.Api.Clock.UtcNow).IsSuccess);
            }

            (await db.Customers.SingleAsync(customer => customer.Id == id, Token)).Delete(_shop.Api.Clock.UtcNow);
            return await db.SaveChangesAsync(Token);
        });
        (row, page) = await ReadAsync();
        Assert.Equal((JsonValueKind.Null, JsonValueKind.Null), (row.ValueKind, page.ValueKind));

        // Nor has she a page any more, like somebody who never was there.
        foreach (var path in new[] { $"/customers/{id}", $"/customers/{id}/details", $"/customers/{id}/coupons", "/customers/999" })
        {
            (await _shop.Owner.GetAsync(path)).Refused(HttpStatusCode.NotFound, "CUSTOMER_NOT_FOUND");
        }
    }

    private static string[] Fields(JsonElement shown) => [.. shown.EnumerateObject().Select(field => field.Name)];

    private static async Task<List<JsonElement>> ItemsAsync(Browser admin, string path, object filter) =>
        [.. (await admin.PostAsync(path, filter)).Ok().Json.GetProperty("items").EnumerateArray()];

    private Task<int> IdAsync(string mobile) => _shop.Api.WithDbAsync(async db =>
        (await db.Customers.AsNoTracking().ToListAsync(Token)).Single(customer => customer.Phone?.Value == $"+2{mobile}").Id);

    /// <summary>Another dress for her, and what became of it.</summary>
    private async Task<OrderDesk> NextOrderAsync(Buyer buyer, OrderStatus status, string? coupon = null)
    {
        _shop.Api.Clock.Advance(TimeSpan.FromSeconds(1));
        (await buyer.Shopper.AddAsync(_dress)).Ok();
        if (coupon is not null)
        {
            (await buyer.Shopper.ApplyCouponAsync(coupon)).Ok();
        }

        var desk = await OrderDesk.OpenAsync(_shop, await buyer.OrderAsync(_shop));
        if (status is OrderStatus.Cancelled)
        {
            (await desk.MoveAsync(status, CancelReason.NoAnswer)).Ok();
        }
        else if (status is not OrderStatus.Pending)
        {
            await desk.ReachAsync(status);
        }

        return desk;
    }
}
