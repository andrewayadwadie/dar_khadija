using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T033 (012, US3, FR-012 to FR-014): the order takes exactly the discount she saw, or nothing is saved.</summary>
public sealed class OrderCouponTests(Backing backing) : IAsyncLifetime
{
    private const string Mobile = CustomerSignIn.Mobile;

    private const string OtherMobile = "01234567890";

    private OrderSetup _shop = null!;

    /// <summary>40 pieces at 600.</summary>
    private (int Product, int Variant) _dress;

    /// <summary>40 pieces at 600.</summary>
    private (int Product, int Variant) _scarf;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private CouponTerms Terms => _shop.Api.Terms();

    private CouponTerms FreeShipping => Terms with { Type = CouponType.FreeShipping, Value = null };

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        _dress = await _shop.Catalog.StockedAsync(40);
        _scarf = await _shop.Catalog.StockedAsync(40, "Silk scarf");
        await _shop.SetPriceAsync(_dress.Product, 600);
        await _shop.SetPriceAsync(_scarf.Product, 600);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Theory]
    [InlineData(CouponType.Percentage, 20, 240, 50, 0, 1010)]
    [InlineData(CouponType.FixedAmount, 300, 300, 50, 0, 950)]
    [InlineData(CouponType.FreeShipping, null, 0, 0, 50, 1200)]
    public async Task She_pays_what_the_checkout_showed_and_the_code_leaves_her_bag(
        CouponType type, int? value, int discount, int fee, int waived, int total)
    {
        var coupon = await SaveAsync(Terms with { Type = type, Value = value, TitleEn = "Eid offer", TitleAr = "عرض العيد" });
        var buyer = await BuyerAsync();

        var quote = (await Buyer.QuoteAsync(buyer.Shopper, _shop.Cairo)).Ok();
        Assert.Equal((1200m, (decimal)discount, (decimal)total), (Amount(quote.Json, "subtotal"), Amount(quote.Json, "discount"), Amount(quote.Json, "total")));
        Assert.Equal(((decimal)fee, fee == 0), (
            Amount(quote.Json.GetProperty("shipping"), "fee"), quote.Json.GetProperty("shipping").GetProperty("isFree").GetBoolean()));
        Assert.Equal(("EID20", "Eid offer", "APPLIED", null), (CouponText(quote, "code"), CouponText(quote, "title"), CouponText(quote, "status"), CouponText(quote, "problem")));

        var placed = (await buyer.PlaceAsync(Buyer.Seen(quote))).Created();

        Assert.Equal(total, Amount(placed.Json, "total"));
        var order = Assert.Single(await _shop.OrdersAsync());
        Assert.Equal((coupon, "EID20", type, (decimal?)value), (order.CouponId, order.CouponCode, order.CouponType, order.CouponValue));
        Assert.Equal((1200m, (decimal)discount, (decimal)fee, (decimal)waived, (decimal)total, (decimal)total), (
            order.Subtotal, order.Discount, order.ShippingFee, order.ShippingDiscount, order.Total, order.AmountToCollect));
        Assert.Equal([discount / 2m, discount / 2m], order.Items.Select(item => item.Discount));

        (await buyer.Shopper.AddAsync(_dress.Variant)).Ok();
        Assert.Equal(JsonValueKind.Null, (await buyer.Shopper.BagAsync()).Ok().Json.GetProperty("coupon").ValueKind);
    }

    [Fact]
    public async Task Without_an_address_the_checkout_shows_the_discount_and_no_total()
    {
        await SaveAsync(Terms);
        var buyer = await BuyerAsync();

        var quote = (await Buyer.QuoteAsync(buyer.Shopper)).Ok();

        Assert.Equal((240m, "APPLIED"), (Amount(quote.Json, "discount"), CouponText(quote, "status")));
        Assert.Equal((JsonValueKind.Null, JsonValueKind.Null), (
            quote.Json.GetProperty("shipping").ValueKind, quote.Json.GetProperty("total").ValueKind));
    }

    [Fact]
    public async Task A_code_that_waits_gives_nothing_and_stays_for_her_next_order()
    {
        await SaveAsync(Terms with { MinSubtotal = 1000 });
        var buyer = await BuyerAsync();
        (await buyer.Shopper.RemoveAsync(_scarf.Variant)).Ok();

        var quote = (await Buyer.QuoteAsync(buyer.Shopper, _shop.Cairo)).Ok();
        Assert.Equal((0m, 650m), (Amount(quote.Json, "discount"), Amount(quote.Json, "total")));
        Assert.Equal(("WAITING", "COUPON_MIN_SUBTOTAL", "400"), (CouponText(quote, "status"), CouponText(quote, "problem"), Whole(quote, "remaining")));

        (await buyer.PlaceAsync(Buyer.Seen(quote))).Created();

        var order = Assert.Single(await _shop.OrdersAsync());
        Assert.Equal((null, null, 0m, 650m), (order.CouponId, order.CouponCode, order.Discount, order.Total));
        (await buyer.Shopper.AddAsync(_dress.Variant, 2)).Ok();
        Assert.Equal(("EID20", "APPLIED"), BagCoupon((await buyer.Shopper.BagAsync()).Ok()));
    }

    [Fact]
    public async Task An_order_can_cost_nothing()
    {
        await _shop.ChangeSettingsAsync(freeFrom: 1000, maxOrderTotal: 500);
        await SaveAsync(Terms with { Type = CouponType.FixedAmount, Value = 5000 });
        var buyer = await BuyerAsync();

        var number = await buyer.OrderAsync(_shop);

        var order = Assert.Single(await _shop.OrdersAsync());
        Assert.Equal((number, 1200m, 1200m, 0m, 0m), (order.Number, order.Subtotal, order.Discount, order.Total, order.AmountToCollect));
    }

    [Theory]
    [InlineData("UPDATE Coupons SET IsActive = 0", "COUPON_INVALID")]
    [InlineData("UPDATE Coupons SET ArchivedAt = StartsAt", "COUPON_INVALID")]
    [InlineData("UPDATE Coupons SET EndsAt = DATEADD(hour, 1, StartsAt)", "COUPON_EXPIRED")]
    [InlineData("UPDATE Coupons SET MinSubtotal = 5000", "COUPON_MIN_SUBTOTAL")]
    public async Task A_coupon_that_ended_after_the_checkout_was_shown_names_its_reason(string change, string code)
    {
        await SaveAsync(Terms);
        var buyer = await BuyerAsync();
        var (seen, key) = (await buyer.SeenAsync(_shop.Cairo), Guid.NewGuid());
        await ChangeAsync(change);

        await RefusedAsync(buyer, seen, key, code);

        // She sees the total without it, and confirms that with the same key.
        var now = (await Buyer.QuoteAsync(buyer.Shopper, _shop.Cairo)).Ok();
        Assert.Equal((0m, 1250m, "WAITING", code), (Amount(now.Json, "discount"), Amount(now.Json, "total"), CouponText(now, "status"), CouponText(now, "problem")));
        (await buyer.PlaceAsync(Buyer.Seen(now), key)).Created();
        var order = Assert.Single(await _shop.OrdersAsync());
        Assert.Equal((null, 1250m), (order.CouponId, order.Total));
    }

    [Theory]
    [InlineData("UPDATE Coupons SET Value = 10", 120)]
    [InlineData("UPDATE Coupons SET Value = 30", 360)] // Also a better one is not charged before she has seen it.
    public async Task A_coupon_that_was_edited_after_the_checkout_was_shown_is_confirmed_again(string change, int discount)
    {
        await SaveAsync(Terms);
        var buyer = await BuyerAsync();
        var (seen, key) = (await buyer.SeenAsync(_shop.Cairo), Guid.NewGuid());
        await ChangeAsync(change);

        await RefusedAsync(buyer, seen, key, "COUPON_CHANGED");

        var placed = (await buyer.PlaceAsync(await buyer.SeenAsync(_shop.Cairo), key)).Created();
        Assert.Equal(1250m - discount, Amount(placed.Json, "total"));
        Assert.Equal(discount, Assert.Single(await _shop.OrdersAsync()).Discount);
        Assert.Equal(placed.Body, (await buyer.PlaceAsync(seen, key)).Ok().Body); // The same key never orders twice.
    }

    [Fact]
    public async Task The_last_use_that_someone_else_took_is_told()
    {
        await SaveAsync(Terms with { UsageLimit = 1 });
        var (first, second) = (await BuyerAsync(), await BuyerAsync(OtherMobile));
        var (seen, key) = (await second.SeenAsync(_shop.Cairo), Guid.NewGuid());
        await first.OrderAsync(_shop);

        await RefusedAsync(second, seen, key, "COUPON_USED_UP");
        (await second.PlaceAsync(await second.SeenAsync(_shop.Cairo), key)).Created();

        Assert.Equal([240m, 0m], (await _shop.OrdersAsync()).Select(order => order.Discount));
    }

    [Fact]
    public async Task A_code_applied_or_taken_off_on_her_phone_is_confirmed_again()
    {
        await SaveAsync(Terms);
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1), (_scarf.Variant, 1));
        var without = await buyer.SeenAsync(_shop.Cairo);
        (await buyer.Shopper.ApplyCouponAsync("EID20")).Ok();

        await RefusedAsync(buyer, without, Guid.NewGuid(), "COUPON_CHANGED");
        var with = await buyer.SeenAsync(_shop.Cairo);
        (await buyer.Shopper.RemoveCouponAsync()).Ok();
        await RefusedAsync(buyer, with, Guid.NewGuid(), "COUPON_CHANGED");
    }

    [Fact]
    public async Task What_her_browser_sends_is_never_charged()
    {
        await SaveAsync(Terms with { IsActive = false });
        var buyer = await _shop.BuyerAsync(Mobile, (_dress.Variant, 1));
        var line = new { variantId = _dress.Variant, quantity = 1, unitPrice = 600 };

        await RefusedAsync(
            buyer, new { lines = new[] { line }, discount = 600, couponCode = "EID20", shippingFee = 50, total = 50 }, Guid.NewGuid(),
            "COUPON_CHANGED");
        (await buyer.SendAsync(new
        {
            addressId = buyer.AddressId, idempotencyKey = Guid.NewGuid(), seen = new { lines = new[] { line }, shippingFee = 50, total = 650 },
        })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED"); // The discount is not optional.
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Cancelling_gives_the_use_back(bool byHer)
    {
        await SaveAsync(Terms with { UsageLimit = 1, PerCustomerLimit = 1, FirstOrderOnly = true });
        var (first, second) = (await BuyerAsync(), await BuyerAsync(OtherMobile));
        var number = await first.OrderAsync(_shop);
        Assert.Equal(("EID20", "WAITING"), BagCoupon((await second.Shopper.BagAsync()).Ok()));

        if (byHer)
        {
            (await first.Shopper.SendAsync(HttpMethod.Post, $"/me/orders/{number}/cancel?lang=en", new { reason = "ChangedMind" })).Ok();
        }
        else
        {
            (await (await OrderDesk.OpenAsync(_shop, number)).MoveAsync(OrderStatus.Cancelled, CancelReason.NoAnswer)).Ok();
        }

        Assert.Equal(("EID20", "APPLIED"), BagCoupon((await second.Shopper.BagAsync()).Ok()));
        (await first.Shopper.AddAsync(_dress.Variant)).Ok();
        (await first.Shopper.ApplyCouponAsync("EID20")).Ok(); // Her own limits count orders that were not cancelled too.
        await second.OrderAsync(_shop);
        var orders = await _shop.OrdersAsync();
        Assert.Equal([(OrderStatus.Cancelled, 240m), (OrderStatus.Pending, 240m)], orders.Select(order => (order.Status, order.Discount)));
    }

    [Fact]
    public async Task Returning_keeps_the_use_and_takes_off_what_she_paid_for_the_line()
    {
        await SaveAsync(Terms with { UsageLimit = 1 });
        var buyer = await BuyerAsync();
        var desk = await OrderDesk.OpenAsync(_shop, await buyer.OrderAsync(_shop));
        await desk.ReachAsync(OrderStatus.Delivered);
        Assert.Equal(1010, desk.AmountToCollect);

        (await desk.ReturnAsync([(await desk.ItemAsync(_shop, _dress.Variant), true)])).Ok();
        Assert.Equal((1010m - 480, "Delivered"), (desk.AmountToCollect, desk.Status));
        (await desk.ReturnAsync([(await desk.ItemAsync(_shop, _scarf.Variant), true)])).Ok();
        Assert.Equal((0m, "Returned"), (desk.AmountToCollect, desk.Status));

        (await buyer.Shopper.AddAsync(_dress.Variant)).Ok();
        (await buyer.Shopper.ApplyCouponAsync("EID20")).Refused(HttpStatusCode.Conflict, "COUPON_USED_UP");
    }

    [Fact]
    public async Task A_code_of_a_batch_works_once_and_the_order_names_it()
    {
        var batch = Coupon.CreateBatch(Terms with { PerCustomerLimit = null }, "RMD", 2, _shop.Api.Clock.UtcNow).Value;
        List<string> codes = [.. batch.Codes.Select(code => code.Code)];
        var id = await _shop.Api.SaveCouponAsync(batch);
        var (first, second) = (await BuyerAsync(code: codes[0]), await BuyerAsync(OtherMobile, codes[0]));
        var seen = await second.SeenAsync(_shop.Cairo);
        await first.OrderAsync(_shop);

        await RefusedAsync(second, seen, Guid.NewGuid(), "COUPON_USED_UP");
        (await second.Shopper.ApplyCouponAsync(codes[1])).Ok();
        await second.OrderAsync(_shop);

        Assert.Equal<(int?, string?)>([(id, codes[0]), (id, codes[1])], (await _shop.OrdersAsync()).Select(order => (order.CouponId, order.CouponCode)));
    }

    [Fact]
    public async Task Another_governorate_keeps_the_free_delivery()
    {
        await SaveAsync(FreeShipping);
        var buyer = await BuyerAsync();
        var desk = await OrderDesk.OpenAsync(_shop, await buyer.OrderAsync(_shop));

        var quote = (await desk.QuoteAsync(_shop.Giza)).Ok();
        Assert.Equal(["shippingFee", "total"], quote.Json.EnumerateObject().Select(field => field.Name));
        Assert.Equal((0m, 1200m), (Amount(quote.Json, "shippingFee"), Amount(quote.Json, "total")));
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Giza), 1200)).Ok();

        Assert.Equal((0m, 70m, 1200m, 1200m), (
            Amount(desk.Shown, "shippingFee"), Amount(desk.Shown, "shippingDiscount"), Amount(desk.Shown, "total"), desk.AmountToCollect));
    }

    [Fact]
    public async Task Everyone_reads_the_same_amounts_and_editing_the_coupon_changes_none()
    {
        var id = await SaveAsync(Terms with { Value = 25 });
        await SaveAsync(FreeShipping, "SHIP");
        var buyer = await BuyerAsync();
        var number = await buyer.OrderAsync(_shop);
        var other = await BuyerAsync(OtherMobile, "SHIP");
        var free = await other.OrderAsync(_shop);
        var plain = await (await _shop.BuyerAsync("01512345678", (_dress.Variant, 1))).OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);

        var hers = (await ReadAsync(buyer, number)).Ok();
        Assert.Equal((1200m, 300m, 50m, 950m, 950m), (
            Amount(hers.Json, "subtotal"), Amount(hers.Json, "discount"), Amount(hers.Json, "shippingFee"), Amount(hers.Json, "total"),
            Amount(hers.Json, "amountToCollect")));
        Assert.Equal(("EID20", false), (hers.Text("couponCode"), hers.Json.GetProperty("freeShippingByCoupon").GetBoolean()));
        Assert.Equal([150m, 150m], ItemDiscounts(hers.Json));

        var print = (await _shop.Owner.GetAsync($"/orders/{desk.Id}/print")).Ok();
        foreach (var shown in new[] { desk.Shown, print.Json.GetProperty("order") })
        {
            Assert.Equal((1200m, 300m, 0m, 950m), (
                Amount(shown, "subtotal"), Amount(shown, "discount"), Amount(shown, "shippingDiscount"), Amount(shown, "total")));
            Assert.Equal([150m, 150m], ItemDiscounts(shown));
            var coupon = shown.GetProperty("coupon");
            Assert.Equal((id, "EID20", "Percentage", 25m), (
                coupon.GetProperty("id").GetInt32(), coupon.GetProperty("code").GetString(), coupon.GetProperty("type").GetString(),
                Amount(coupon, "value")));
        }

        var shipped = (await ReadAsync(other, free)).Ok();
        Assert.Equal((0m, 0m, 1200m, "SHIP", true), (
            Amount(shipped.Json, "discount"), Amount(shipped.Json, "shippingFee"), Amount(shipped.Json, "total"), shipped.Text("couponCode"),
            shipped.Json.GetProperty("freeShippingByCoupon").GetBoolean()));
        var shippedDesk = await OrderDesk.OpenAsync(_shop, free);
        Assert.Equal((50m, JsonValueKind.Null), (
            Amount(shippedDesk.Shown, "shippingDiscount"), shippedDesk.Shown.GetProperty("coupon").GetProperty("value").ValueKind));
        Assert.Equal(JsonValueKind.Null, (await OrderDesk.OpenAsync(_shop, plain)).Shown.GetProperty("coupon").ValueKind);

        var rows = (await _shop.Owner.PostAsync("/orders/export", new { })).Ok().Body.TrimEnd().Split("\r\n").Select(row => row.Split(',')).ToList();
        Assert.Equal((12, "الخصم (EGP)", "كود الخصم"), (rows[0].Length, Bare(rows[0][7]), Bare(rows[0][^1])));
        Assert.Equal(["1200.00", "300.00", "50.00", "950.00", "950.00", "EID20"], Row(number)[6..]);
        Assert.Equal(["1200.00", "0.00", "0.00", "1200.00", "1200.00", "SHIP"], Row(free)[6..]);
        Assert.Equal(["600.00", "0.00", "50.00", "650.00", "650.00", ""], Row(plain)[6..]);

        await ChangeAsync("UPDATE Coupons SET Value = 5, Name = 'Another offer', IsActive = 0 WHERE Code = 'EID20'");
        Assert.Equal(hers.Body, (await ReadAsync(buyer, number)).Ok().Body);
        Assert.Equal(print.Body, (await _shop.Owner.GetAsync($"/orders/{desk.Id}/print")).Ok().Body);

        string[] Row(string order) => [.. rows.Single(row => Bare(row[0]) == order).Select(Bare)];
    }

    [Fact]
    public async Task Deleting_her_account_takes_her_off_the_chosen_customers()
    {
        var her = await _shop.SignedInAsync();
        await _shop.SignedInAsync(OtherMobile);
        var ids = await _shop.Api.WithDbAsync(db => db.Customers.OrderBy(customer => customer.Id).Select(customer => customer.Id).ToListAsync(Token));
        var coupon = await SaveAsync(Terms with { OnlyChosenCustomers = true, CustomerIds = ids });
        Assert.Equal(ids, await ChosenAsync(coupon));

        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var challenge = (await her.SendAsync(HttpMethod.Post, "/me/deletion/code")).Ok().Text("challengeId");
        (await her.SendAsync(HttpMethod.Post, "/me/deletion", new { challengeId = challenge, code = _shop.Messages.Code })).Ok();

        Assert.Equal([ids[1]], await ChosenAsync(coupon));
    }

    private Task<List<int>> ChosenAsync(int coupon) => _shop.Api.WithDbAsync(db => db.CouponCustomers
        .Where(row => row.CouponId == coupon).OrderBy(row => row.CustomerId).Select(row => row.CustomerId).ToListAsync(Token));

    private Task<int> SaveAsync(CouponTerms terms, string code = "EID20") => _shop.Api.SaveCouponAsync(terms, code);

    /// <summary>What an admin saves, whichever route does it.</summary>
    /// <param name="sql">Written in these tests.</param>
    private Task<int> ChangeAsync(string sql) => _shop.Api.SaveAsync(db => db.Database.ExecuteSqlRawAsync(sql, Token));

    /// <summary>A customer with both products in her bag, 1200 in all, and this code on it.</summary>
    private async Task<Buyer> BuyerAsync(string phone = Mobile, string code = "EID20")
    {
        var buyer = await _shop.BuyerAsync(phone, (_dress.Variant, 1), (_scarf.Variant, 1));
        (await buyer.Shopper.ApplyCouponAsync(code)).Ok();
        return buyer;
    }

    /// <summary>The refusal, with stock, orders, bag and code as they were.</summary>
    private async Task RefusedAsync(Buyer buyer, object seen, Guid key, string code)
    {
        var before = await _shop.StateAsync(buyer.Shopper) + (await buyer.Shopper.BagAsync()).Body;
        (await buyer.PlaceAsync(seen, key)).Refused(HttpStatusCode.Conflict, code);
        Assert.Equal(before, await _shop.StateAsync(buyer.Shopper) + (await buyer.Shopper.BagAsync()).Body);
    }

    private static Task<Answer> ReadAsync(Buyer buyer, string number) => buyer.Shopper.SendAsync(HttpMethod.Get, $"/me/orders/{number}?lang=en");

    private static decimal Amount(JsonElement shown, string name) => shown.GetProperty(name).GetDecimal();

    private static IEnumerable<decimal> ItemDiscounts(JsonElement order) =>
        order.GetProperty("items").EnumerateArray().Select(item => Amount(item, "discount"));

    private static string? CouponText(Answer quote, string field) => quote.Json.GetProperty("coupon").GetProperty(field).GetString();

    private static string Whole(Answer quote, string field) =>
        $"{decimal.ToInt32(Amount(quote.Json.GetProperty("coupon"), field))}";

    private static (string? Code, string? Status) BagCoupon(Answer bag) => (CouponText(bag, "code"), CouponText(bag, "status"));

    private static string Bare(string cell) => cell.Trim('\uFEFF', '"');
}
