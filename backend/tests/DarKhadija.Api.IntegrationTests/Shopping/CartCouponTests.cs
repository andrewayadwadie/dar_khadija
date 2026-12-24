using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Shopping;

/// <summary>T019: the bag keeps a code, and every read says what it gives or why it waits (012, US2).</summary>
public sealed class CartCouponTests(Backing backing) : IAsyncLifetime
{
    private const decimal Price = 1200;

    private OrderSetup _shop = null!;
    private int _product;
    private int _variant;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private DateTime Now => _shop.Api.Clock.UtcNow;

    private CouponTerms Terms => _shop.Api.Terms();

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        (_product, _variant) = await _shop.Catalog.StockedAsync(9);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Each_type_takes_off_what_it_is_worth(bool isCustomer)
    {
        await _shop.SetPriceAsync(_product, 333);
        var her = await ShopperAsync(isCustomer, pieces: 1);
        Assert.Equal((333, 0, 333, null), Amounts((await her.BagAsync()).Ok()));
        var percentage = Terms with { Value = 15 };
        await SaveAsync(percentage with
        {
            TitleAr = "عرض العيد", TitleEn = "Eid offer", DescriptionAr = "على كل القطع", DescriptionEn = "On every piece",
        }, "EID15");
        await SaveAsync(percentage with { Value = 50, MaxDiscount = 100 }, "CAPPED");
        await SaveAsync(percentage with { Type = CouponType.FixedAmount, Value = 150 }, "FIXED");
        await SaveAsync(percentage with { Type = CouponType.FixedAmount, Value = 500 }, "MORE");
        await SaveAsync(percentage with { Type = CouponType.FreeShipping, Value = null }, "SHIP");

        var applied = (await her.ApplyCouponAsync(" eid١٥ ")).Ok();

        Assert.Equal("no-store", applied.CacheControl);
        Assert.Equal((333, 50, 283, "APPLIED"), Amounts(applied)); // 49.95 as a whole pound.
        Assert.Equal(applied.Body, (await her.BagAsync()).Ok().Body);
        var coupon = applied.Json.GetProperty("coupon");
        Assert.Equal(("EID15", "Eid offer", "On every piece", "Percentage", 15m), (
            Text(coupon, "code"), Text(coupon, "title"), Text(coupon, "description"), Text(coupon, "type"), coupon.GetProperty("value").GetDecimal()));
        Assert.Equal((null, null, false), (
            Text(coupon, "problem"), Text(coupon, "remaining"), coupon.GetProperty("checkedAtCheckout").GetBoolean()));
        Assert.Equal("عرض العيد", Text((await her.BagAsync("ar")).Ok().Json.GetProperty("coupon"), "title"));

        Assert.Equal((333, 100, 233, "APPLIED"), Amounts((await her.ApplyCouponAsync("CAPPED")).Ok()));
        Assert.Equal((333, 150, 183, "APPLIED"), Amounts((await her.ApplyCouponAsync("FIXED")).Ok()));
        Assert.Equal((333, 333, 0, "APPLIED"), Amounts((await her.ApplyCouponAsync("MORE")).Ok()));

        var free = (await her.ApplyCouponAsync("SHIP")).Ok();
        Assert.Equal((333, 0, 333, "APPLIED"), Amounts(free));
        Assert.Equal(("FreeShipping", null, true), (
            Text(free.Json.GetProperty("coupon"), "type"), Text(free.Json.GetProperty("coupon"), "value"), IsDeliveryFree(free)));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_refusal_says_why_and_leaves_the_older_code(bool isCustomer)
    {
        await _shop.ChangeSettingsAsync(freeFrom: 1000);
        var (scarf, _) = await _shop.Catalog.StockedAsync(8, "Silk scarf");
        await SaveAsync(Terms, "KEEP");
        await SaveAsync(Terms with { IsActive = false }, "OFF");
        await SaveAsync(Terms with { StartsAt = Now.AddSeconds(1) }, "SOON");
        await SaveAsync(Terms with { EndsAt = Now }, "OVER");
        await SaveAsync(Terms with { Scope = CouponScope.Products, ProductIds = [scarf] }, "SCARF");
        await SaveAsync(Terms with { MinSubtotal = 1450 }, "BIG");
        await SaveAsync(Terms with { MinItems = 3 }, "MANY");
        await SaveAsync(Terms with { Type = CouponType.FreeShipping, Value = null }, "SHIP");
        await UseAsync("01555555555", await SaveAsync(Terms with { UsageLimit = 1 }, "LAST"), "LAST");
        var archived = Coupon.Create(Terms, "GONE", Now).Value;
        archived.Archive(Now);
        await _shop.Api.SaveCouponAsync(archived);
        var her = await ShopperAsync(isCustomer, pieces: 1);
        var before = (await her.ApplyCouponAsync("KEEP")).Ok();
        Assert.Equal((Price, 240, 960, "APPLIED"), Amounts(before));

        (string Code, string Problem, decimal? Remaining)[] refused =
        [
            ("NOBODY", "COUPON_INVALID", null),
            ("عيد", "COUPON_INVALID", null),
            (new string('A', 200), "COUPON_INVALID", null),
            ("OFF", "COUPON_INVALID", null),
            ("GONE", "COUPON_INVALID", null),
            ("SOON", "COUPON_NOT_STARTED", null),
            ("OVER", "COUPON_EXPIRED", null),
            ("LAST", "COUPON_USED_UP", null),
            ("SCARF", "COUPON_NOT_APPLICABLE", null),
            ("BIG", "COUPON_MIN_SUBTOTAL", 250),
            ("MANY", "COUPON_MIN_ITEMS", 2),
            ("SHIP", "COUPON_DELIVERY_FREE", null),
        ];
        foreach (var (code, problem, remaining) in refused)
        {
            var answer = await her.ApplyCouponAsync(code);

            answer.Refused(HttpStatusCode.Conflict, problem);
            Assert.Equal(remaining, answer.Json.TryGetProperty("remaining", out var missing) ? missing.GetDecimal() : null);
            Assert.Equal(before.Body, (await her.BagAsync()).Ok().Body);
        }
    }

    [Fact]
    public async Task What_a_coupon_asks_about_her_is_checked_once_she_is_signed_in()
    {
        var once = await SaveAsync(Terms with { PerCustomerLimit = 1 }, "ONCE");
        await SaveAsync(Terms with { FirstOrderOnly = true }, "FIRST");
        var sara = await UseAsync("01555555555", once, "ONCE");
        var chosen = await _shop.Api.WithDbAsync(db => db.Customers.Select(customer => customer.Id).SingleAsync(Token));
        await SaveAsync(Terms with { OnlyChosenCustomers = true, CustomerIds = [chosen] }, "CHOSEN");
        var guest = await ShopperAsync(isCustomer: false, pieces: 1);
        var mona = await ShopperAsync(isCustomer: true, pieces: 1);
        (await sara.AddAsync(_variant)).Ok();

        foreach (var code in new[] { "ONCE", "FIRST", "CHOSEN" })
        {
            Assert.Equal(("APPLIED", true), Applied(await guest.ApplyCouponAsync(code)));
        }

        Assert.Equal(("APPLIED", false), Applied(await mona.ApplyCouponAsync("ONCE")));
        Assert.Equal(("APPLIED", false), Applied(await mona.ApplyCouponAsync("FIRST")));
        (await mona.ApplyCouponAsync("CHOSEN")).Refused(HttpStatusCode.Conflict, "COUPON_NOT_FOR_YOU");
        (await sara.ApplyCouponAsync("ONCE")).Refused(HttpStatusCode.Conflict, "COUPON_CUSTOMER_LIMIT");
        (await sara.ApplyCouponAsync("FIRST")).Refused(HttpStatusCode.Conflict, "COUPON_FIRST_ORDER_ONLY");
        Assert.Equal(("APPLIED", false), Applied(await sara.ApplyCouponAsync("CHOSEN")));

        static (string?, bool) Applied(Answer answer)
        {
            var coupon = answer.Ok().Json.GetProperty("coupon");
            return (Text(coupon, "status"), coupon.GetProperty("checkedAtCheckout").GetBoolean());
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_code_that_no_longer_fits_waits_and_comes_back_by_itself(bool isCustomer)
    {
        var id = await SaveAsync(Terms with { MinSubtotal = 2000, TitleAr = "عرض العيد", TitleEn = "Eid offer" }, "EID20");
        var her = await ShopperAsync(isCustomer, pieces: 2);
        Assert.Equal((2400, 480, 1920, "APPLIED"), Amounts((await her.ApplyCouponAsync("EID20")).Ok()));

        var fewer = (await her.ChangeAsync(_variant, 1)).Ok();
        Assert.Equal((1200, 0, 1200, "WAITING"), Amounts(fewer));
        Assert.Equal(("COUPON_MIN_SUBTOTAL", 800m, "Eid offer"), (Problem(fewer),
            fewer.Json.GetProperty("coupon").GetProperty("remaining").GetDecimal(), Text(fewer.Json.GetProperty("coupon"), "title")));
        Assert.Equal((2400, 480, 1920, "APPLIED"), Amounts((await her.ChangeAsync(_variant, 2)).Ok()));

        await ExecuteAsync($"UPDATE Coupons SET EndsAt = {Now} WHERE Id = {id}");
        Assert.Equal("COUPON_EXPIRED", await WaitsAsync());
        await ExecuteAsync($"UPDATE Coupons SET EndsAt = NULL WHERE Id = {id}");
        await AppliesAsync();

        await ExecuteAsync($"UPDATE Coupons SET IsActive = 0 WHERE Id = {id}");
        Assert.Equal("COUPON_INVALID", await WaitsAsync());
        var off = (await her.BagAsync()).Ok().Json.GetProperty("coupon");
        // As for a code nobody knows.
        Assert.Equal(("EID20", null, null, null), (Text(off, "code"), Text(off, "title"), Text(off, "type"), Text(off, "value")));
        await ExecuteAsync($"UPDATE Coupons SET IsActive = 1 WHERE Id = {id}");
        await AppliesAsync();

        // Nothing is left to judge it by, but the code is still hers.
        Assert.Equal((0, 0, 0, null), Amounts((await her.RemoveAsync(_variant)).Ok()));
        Assert.Equal((0, 0, 0, null), Amounts((await her.BagAsync()).Ok()));
        (await her.AddAsync(_variant, 2)).Ok();
        await AppliesAsync();

        async Task<string?> WaitsAsync()
        {
            var bag = (await her.BagAsync()).Ok();
            Assert.Equal((2400, 0, 2400, "WAITING"), Amounts(bag));
            return Problem(bag);
        }

        async Task AppliesAsync() => Assert.Equal((2400, 480, 1920, "APPLIED"), Amounts((await her.BagAsync()).Ok()));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Reading_the_bag_writes_nothing(bool isCustomer)
    {
        await SaveAsync(Terms with { MinItems = 2 }, "EID20");
        var her = await ShopperAsync(isCustomer, pieces: 2);
        (await her.ApplyCouponAsync("EID20")).Ok();
        await AssertUnchangedAsync("APPLIED");
        (await her.ChangeAsync(_variant, 1)).Ok();
        await AssertUnchangedAsync("WAITING");

        async Task AssertUnchangedAsync(string status)
        {
            var before = await StoredAsync();
            _shop.Api.Clock.Advance(TimeSpan.FromSeconds(30));
            Assert.Equal(status, Amounts((await her.BagAsync()).Ok()).Status);
            Assert.Equal(before, await StoredAsync());
            Assert.Contains("EID20", before, StringComparison.Ordinal);
        }

        async Task<string> StoredAsync() => isCustomer
            ? await _shop.Api.WithDbAsync(async db => string.Join(';',
                (await db.Set<Cart>().AsNoTracking().ToListAsync(Token)).Select(cart => $"{cart.CouponCode} {cart.UpdatedAt:O}")
                .Concat((await db.Set<CartItem>().AsNoTracking().ToListAsync(Token)).Select(item => $"{item.VariantId} {item.Quantity} {item.PriceSeen}"))))
            : string.Join(';', (await Shopper.Redis(_shop.Api).HashGetAllAsync(her.CartKey)).Select(field => field.ToString()).Order());
    }

    [Fact]
    public async Task An_empty_bag_takes_no_code_and_does_not_tell_whether_it_exists()
    {
        await SaveAsync(Terms, "EID20");
        var visitor = new Shopper(_shop.Api);
        var emptied = await ShopperAsync(isCustomer: false, pieces: 1);
        (await emptied.RemoveAsync(_variant)).Ok();
        var customer = await _shop.SignedInAsync();

        foreach (var her in new[] { visitor, emptied, customer })
        {
            for (var time = 0; time < 12; time++)
            {
                (await her.ApplyCouponAsync("NOBODY")).Refused(HttpStatusCode.Conflict, "CART_EMPTY"); // Nor does it count as a try.
            }

            (await her.ApplyCouponAsync("EID20")).Refused(HttpStatusCode.Conflict, "CART_EMPTY");
        }

        Assert.Null(visitor.GuestId);
        (await emptied.AddAsync(_variant)).Ok();
        Assert.Null(Amounts((await emptied.BagAsync()).Ok()).Status);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Another_code_replaces_it_and_only_she_takes_it_off(bool isCustomer)
    {
        await SaveAsync(Terms, "EID20");
        await SaveAsync(Terms with { Value = 10 }, "SUMMER");
        var her = await ShopperAsync(isCustomer, pieces: 1);
        (await her.ApplyCouponAsync("EID20")).Ok();

        Assert.Equal("SUMMER", Text((await her.ApplyCouponAsync("SUMMER")).Ok().Json.GetProperty("coupon"), "code"));
        Assert.Equal((Price, 120, 1080, "APPLIED"), Amounts((await her.BagAsync()).Ok()));

        var removed = (await her.RemoveCouponAsync()).Ok();
        Assert.Equal("no-store", removed.CacheControl);
        Assert.Equal((Price, 0, Price, null), Amounts(removed));
        Assert.Equal(removed.Body, (await her.RemoveCouponAsync()).Ok().Body); // Without one it is fine too.
        Assert.Equal(removed.Body, (await her.BagAsync()).Ok().Body);
    }

    [Fact]
    public async Task Removing_a_code_makes_no_guest()
    {
        var visitor = new Shopper(_shop.Api);

        Assert.Equal((0, 0, 0, null), Amounts((await visitor.RemoveCouponAsync()).Ok()));

        Assert.Null(visitor.GuestId);
    }

    [Fact]
    public async Task Free_shipping_is_reached_before_the_discount()
    {
        await _shop.ChangeSettingsAsync(freeFrom: 2000);
        await SaveAsync(Terms, "EID20");
        await SaveAsync(Terms with { Type = CouponType.FreeShipping, Value = null }, "SHIP");
        var her = await ShopperAsync(isCustomer: false, pieces: 1);

        Assert.Equal((800, false), Shipping((await her.ApplyCouponAsync("EID20")).Ok()));
        var enough = (await her.ChangeAsync(_variant, 2)).Ok();
        Assert.Equal((2400, 480, 1920, "APPLIED"), Amounts(enough));
        Assert.Equal((0, true), Shipping(enough));

        (await her.ApplyCouponAsync("SHIP")).Refused(HttpStatusCode.Conflict, "COUPON_DELIVERY_FREE");
        (await her.ChangeAsync(_variant, 1)).Ok();
        Assert.Equal((800, true), Shipping((await her.ApplyCouponAsync("SHIP")).Ok())); // Free by the coupon, 800 before it is free anyway.
        var both = (await her.ChangeAsync(_variant, 2)).Ok();
        Assert.Equal(("COUPON_DELIVERY_FREE", (0m, true)), (Problem(both), Shipping(both)));

        static (decimal Remaining, bool IsFree) Shipping(Answer bag) =>
            (bag.Json.GetProperty("freeShipping").GetProperty("remaining").GetDecimal(), IsDeliveryFree(bag));
    }

    [Fact]
    public async Task Applying_keeps_a_guest_for_another_30_days()
    {
        await SaveAsync(Terms, "EID20");
        var her = await ShopperAsync(isCustomer: false, pieces: 1);
        (await her.SaveFavoriteAsync(_product)).Ok();

        foreach (var call in (Func<Task<Answer>>[])[() => her.ApplyCouponAsync("EID20"), her.RemoveCouponAsync])
        {
            await Shopper.Redis(_shop.Api).KeyExpireAsync(her.CartKey, TimeSpan.FromMinutes(5));
            await Shopper.Redis(_shop.Api).KeyExpireAsync(her.FavoritesKey, TimeSpan.FromMinutes(5));

            Assert.Contains("guest_id=", Assert.Single((await call()).Ok().SetCookies), StringComparison.Ordinal);

            Assert.True(await Shopper.Redis(_shop.Api).KeyTimeToLiveAsync(her.CartKey) > TimeSpan.FromDays(29));
            Assert.True(await Shopper.Redis(_shop.Api).KeyTimeToLiveAsync(her.FavoritesKey) > TimeSpan.FromDays(29));
        }
    }

    [Fact]
    public async Task A_request_without_a_code_is_refused()
    {
        var her = await ShopperAsync(isCustomer: false, pieces: 1);

        (await her.ApplyCouponAsync(null)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await her.ApplyCouponAsync("  ")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    private static (decimal Subtotal, decimal Discount, decimal After, string? Status) Amounts(Answer bag) => (
        bag.Json.GetProperty("subtotal").GetDecimal(),
        bag.Json.GetProperty("discount").GetDecimal(),
        bag.Json.GetProperty("discountedSubtotal").GetDecimal(),
        bag.Json.GetProperty("coupon") is { ValueKind: JsonValueKind.Object } coupon ? Text(coupon, "status") : null);

    private static string? Problem(Answer bag) => Text(bag.Json.GetProperty("coupon"), "problem");

    private static bool IsDeliveryFree(Answer bag) => bag.Json.GetProperty("shipping").GetProperty("isFree").GetBoolean();

    private static string? Text(JsonElement item, string name) =>
        item.GetProperty(name) is { ValueKind: not JsonValueKind.Null } value ? value.ToString() : null;

    private Task<int> SaveAsync(CouponTerms terms, string code) => _shop.Api.SaveCouponAsync(terms, code);

    private Task<int> ExecuteAsync(FormattableString sql) =>
        _shop.Api.WithDbAsync(db => db.Database.ExecuteSqlAsync(sql, Token));

    private async Task<Shopper> ShopperAsync(bool isCustomer, int pieces)
    {
        var shopper = isCustomer ? await _shop.SignedInAsync() : new Shopper(_shop.Api);
        (await shopper.AddAsync(_variant, pieces)).Ok();
        return shopper;
    }

    /// <summary>A new customer with an order that has the coupon. Placing one takes the coupon from Phase 6 on.</summary>
    private async Task<Shopper> UseAsync(string phone, int coupon, string code)
    {
        var buyer = await _shop.BuyerAsync(phone, (_variant, 1));
        var number = await buyer.OrderAsync(_shop);
        await ExecuteAsync(
            $"UPDATE Orders SET CouponId = {coupon}, CouponCode = {code}, CouponType = 1, CouponValue = 20 WHERE Number = {number}");
        return buyer.Shopper;
    }
}
