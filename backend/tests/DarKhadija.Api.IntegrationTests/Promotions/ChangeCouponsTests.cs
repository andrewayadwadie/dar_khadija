using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Promotions;

/// <summary>T042, T053: an admin changes, stops and deletes coupons, also those that orders have, and chooses customers (012, US4, US6).</summary>
public sealed class ChangeCouponsTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    /// <summary>40 pieces at 600.</summary>
    private int _dress;

    /// <summary>40 pieces at 600.</summary>
    private int _scarf;

    private int _phones;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private DateTime Now => _shop.Api.Clock.UtcNow;

    /// <summary>20% off everything since yesterday.</summary>
    private CouponBody Eid20 => new(Now.AddDays(-1));

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        (var dress, _dress) = await _shop.Catalog.StockedAsync(40);
        (var scarf, _scarf) = await _shop.Catalog.StockedAsync(40, "Silk scarf");
        await _shop.SetPriceAsync(dress, 600);
        await _shop.SetPriceAsync(scarf, 600);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Everything_about_an_unused_coupon_can_change_but_only_from_its_newest_version()
    {
        var created = await CreateAsync(Eid20);
        var (id, version) = (CatalogSetup.Id(created.Json), created.Text("version")!);

        var changed = (await _shop.Owner.PutAsync($"/coupons/{id}", new CouponBody(Now.AddDays(2))
        {
            Code = "summer-٢٧", Name = "Summer", Type = "FixedAmount", Value = 150, MinSubtotal = 900, UsageLimit = 10, IsActive = false, Version = version,
        })).Ok();

        Assert.Equal(("SUMMER-27", "Summer", "FixedAmount", "Disabled"), (
            changed.Text("code"), changed.Text("name"), changed.Text("type"), changed.Text("status")));
        Assert.NotEqual(version, changed.Text("version"));
        Assert.Equal(changed.Body, (await _shop.Owner.GetAsync($"/coupons/{id}")).Ok().Body);

        (await _shop.Owner.PutAsync($"/coupons/{id}", Eid20 with { Version = version })).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        (await SwitchAsync(id, true, version)).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        (await _shop.Owner.PutAsync($"/coupons/{id}", Eid20)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shop.Owner.PutAsync("/coupons/999", Eid20 with { Version = version })).Refused(HttpStatusCode.NotFound, "COUPON_NOT_FOUND");
        Assert.Equal("SUMMER-27", (await _shop.Owner.GetAsync($"/coupons/{id}")).Ok().Text("code"));

        // The old code is free again, and a taken one is still refused.
        await CreateAsync(Eid20);
        var taken = await _shop.Owner.PutAsync($"/coupons/{id}", Eid20 with { Version = changed.Text("version") });
        taken.Refused(HttpStatusCode.Conflict, "COUPON_CODE_TAKEN");
        Assert.True(taken.Json.GetProperty("errors").TryGetProperty("code", out _));

        var entry = Assert.Single(await _shop.Api.AuditAsync(AuditActions.Updated), found => found.EntityType == nameof(Coupon));
        var code = JsonElement.Parse(entry.ChangesJson!).GetProperty("code");
        Assert.Equal(("EID20", "SUMMER-27"), (code.GetProperty("old").GetString(), code.GetProperty("new").GetString()));
    }

    [Fact]
    public async Task A_used_coupon_keeps_its_code_and_type_and_its_orders_keep_their_discount()
    {
        var id = CatalogSetup.Id((await CreateAsync(Eid20)).Json);
        await OrderAsync("EID20");
        var buyer = await BuyerAsync("EID20");
        await buyer.OrderAsync(_shop);
        var used = (await _shop.Owner.GetAsync($"/coupons/{id}")).Ok();
        Assert.Equal(("True", "2"), (used.Text("isUsed"), used.Text("uses")));
        var body = Eid20 with { Version = used.Text("version") };

        (await _shop.Owner.PutAsync($"/coupons/{id}", body with { Code = "EID21" })).Refused(HttpStatusCode.Conflict, "COUPON_LOCKED");
        (await _shop.Owner.PutAsync($"/coupons/{id}", body with { Type = "FixedAmount", Value = 20 })).Refused(HttpStatusCode.Conflict, "COUPON_LOCKED");
        var below = await _shop.Owner.PutAsync($"/coupons/{id}", body with { UsageLimit = 1 });
        below.Refused(HttpStatusCode.Conflict, "COUPON_LIMIT_BELOW_USES");
        Assert.True(below.Json.GetProperty("errors").TryGetProperty("usageLimit", out _));

        var changed = (await _shop.Owner.PutAsync($"/coupons/{id}", body with { Value = 5, UsageLimit = 2 })).Ok();

        Assert.Equal(("5.00", "Exhausted"), (changed.Text("value"), changed.Text("status")));
        Assert.All(await _shop.OrdersAsync(), order => Assert.Equal((20m, 240m), (order.CouponValue, order.Discount)));
    }

    [Fact]
    public async Task Switched_off_it_stops_at_once_and_switched_on_it_comes_back_to_her_bag()
    {
        var created = await CreateAsync(Eid20);
        var id = CatalogSetup.Id(created.Json);
        var buyer = await BuyerAsync("EID20");

        var off = (await SwitchAsync(id, false, created.Text("version")!)).Ok();
        Assert.Equal(("Disabled", "False"), (off.Text("status"), off.Text("isActive")));
        Assert.Equal(("WAITING", "COUPON_INVALID"), await BagCouponAsync(buyer.Shopper));
        var other = await BuyerAsync(code: null);
        (await other.Shopper.ApplyCouponAsync("EID20")).Refused(HttpStatusCode.Conflict, "COUPON_INVALID");

        (await SwitchAsync(id, true, off.Text("version")!)).Ok();
        Assert.Equal(("APPLIED", null), await BagCouponAsync(buyer.Shopper));
        (await SwitchAsync(999, true, off.Text("version")!)).Refused(HttpStatusCode.NotFound, "COUPON_NOT_FOUND");
    }

    [Fact]
    public async Task An_unused_coupon_is_deleted_and_its_code_is_free_again()
    {
        var id = CatalogSetup.Id((await CreateAsync(Eid20)).Json);
        var buyer = await BuyerAsync("EID20");

        Assert.Equal("Deleted", (await _shop.Owner.DeleteAsync($"/coupons/{id}")).Ok().Text("result"));

        (await _shop.Owner.GetAsync($"/coupons/{id}")).Refused(HttpStatusCode.NotFound, "COUPON_NOT_FOUND");
        (await _shop.Owner.DeleteAsync($"/coupons/{id}")).Refused(HttpStatusCode.NotFound, "COUPON_NOT_FOUND");
        Assert.Equal(("WAITING", "COUPON_INVALID"), await BagCouponAsync(buyer.Shopper));
        Assert.Contains(await _shop.Api.AuditAsync(AuditActions.Deleted), entry => entry.EntityType == nameof(Coupon));
        await CreateAsync(Eid20);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_coupon_that_an_order_has_is_archived_for_good(bool isCancelled)
    {
        var id = CatalogSetup.Id((await CreateAsync(Eid20)).Json);
        var number = await OrderAsync("EID20");
        if (isCancelled)
        {
            await _shop.MoveAsync(number, OrderStatus.Cancelled, CancelReason.CustomerAsked);
        }

        Assert.Equal("Archived", (await _shop.Owner.DeleteAsync($"/coupons/{id}")).Ok().Text("result"));

        var archived = (await _shop.Owner.GetAsync($"/coupons/{id}")).Ok();
        Assert.Equal(("Archived", "EID20"), (archived.Text("status"), archived.Text("code")));
        var version = archived.Text("version")!;
        (await _shop.Owner.PutAsync($"/coupons/{id}", Eid20 with { Version = version })).Refused(HttpStatusCode.Conflict, "COUPON_ARCHIVED");
        (await SwitchAsync(id, false, version)).Refused(HttpStatusCode.Conflict, "COUPON_ARCHIVED");
        (await _shop.Owner.DeleteAsync($"/coupons/{id}")).Refused(HttpStatusCode.Conflict, "COUPON_ARCHIVED");
        (await _shop.Owner.PostAsync("/coupons", Eid20)).Refused(HttpStatusCode.Conflict, "COUPON_CODE_TAKEN");
        Assert.Empty(await ListAsync(""));
        Assert.Equal(["EID20"], await ListAsync("?status=Archived"));
        Assert.Equal(id, Assert.Single(await _shop.OrdersAsync()).CouponId);
    }

    [Fact]
    public async Task An_order_that_is_just_being_placed_counts_when_its_coupon_is_deleted()
    {
        var id = CatalogSetup.Id((await CreateAsync(Eid20)).Json);
        await (await BuyerAsync(code: null)).OrderAsync(_shop);

        // As PlaceOrder does it: the coupon's row is held, and the order names it before the row is let go.
        Task<Answer>? deleting = null;
        await _shop.Api.SaveAsync(async db =>
        {
            await db.Database.ExecuteSqlAsync($"SELECT Id FROM Coupons WITH (UPDLOCK, ROWLOCK) WHERE Id = {id}", Token);
            deleting = Task.Run(() => _shop.Owner.DeleteAsync($"/coupons/{id}"), Token);
            await Eventually.TrueAsync(
                async () => await db.Database.SqlQuery<int>(
                    $"SELECT COUNT(*) AS Value FROM sys.dm_exec_requests WHERE blocking_session_id <> 0 AND database_id = DB_ID()").SingleAsync(Token) == 1,
                TimeSpan.FromSeconds(30));
            return await db.Database.ExecuteSqlAsync(
                $"UPDATE Orders SET CouponId = {id}, CouponCode = 'EID20', CouponType = 1, CouponValue = 20", Token);
        });

        Assert.Equal("Archived", (await deleting!).Ok().Text("result"));
    }

    [Fact]
    public async Task What_was_deleted_since_may_stay_in_the_coupon_but_not_be_chosen_again()
    {
        var gone = CatalogSetup.Id(await _shop.Catalog.CreateAsync(_shop.Catalog.Body("Old abaya")));
        var other = CatalogSetup.Id(await _shop.Catalog.CreateAsync(_shop.Catalog.Body("Older abaya")));
        var created = await CreateAsync(Eid20 with { Scope = "Products", ProductIds = [gone] });
        (await _shop.Owner.DeleteAsync($"/products/{gone}")).Ok();
        (await _shop.Owner.DeleteAsync($"/products/{other}")).Ok();
        var (path, body) = ($"/coupons/{CatalogSetup.Id(created.Json)}", Eid20 with { Scope = "Products", Version = created.Text("version") });

        var refused = await _shop.Owner.PutAsync(path, body with { ProductIds = [gone, other] });
        refused.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(refused.Json.GetProperty("errors").TryGetProperty("productIds", out _));

        var kept = (await _shop.Owner.PutAsync(path, body with { ProductIds = [gone], Name = "Renamed" })).Ok();
        var product = Assert.Single(kept.Json.GetProperty("products").EnumerateArray());
        Assert.Equal((gone, true), (CatalogSetup.Id(product), product.GetProperty("isDeleted").GetBoolean()));
    }

    [Fact]
    public async Task The_list_shows_what_each_coupon_did_and_can_be_sorted_and_filtered_by_type()
    {
        await CreateAsync(Eid20 with { EndsAt = Now.AddDays(9) });
        await CreateAsync(Eid20 with { Code = "SHIP", Type = "FreeShipping", Value = null });
        await CreateAsync(Eid20 with { Code = "SOON", Type = "FixedAmount", Value = 50, EndsAt = Now.AddDays(2) });
        await CreateAsync(new CouponBody(Now.AddDays(-9)) { Code = "OVER", EndsAt = Now.AddDays(-2) });
        await OrderAsync("SHIP");
        await OrderAsync("SHIP");
        await OrderAsync("EID20");
        await _shop.MoveAsync(await OrderAsync("EID20"), OrderStatus.Cancelled, CancelReason.CustomerAsked);

        Assert.Equal(["OVER", "SOON", "SHIP", "EID20"], await ListAsync(""));
        Assert.Equal(["OVER", "SOON", "SHIP", "EID20"], await ListAsync("?sort=Newest"));
        Assert.Equal(["SHIP", "EID20", "OVER", "SOON"], await ListAsync("?sort=MostUsed"));
        // Those that end, the next one first; then those without an end; then those that are over.
        Assert.Equal(["SOON", "EID20", "SHIP", "OVER"], await ListAsync("?sort=EndsSoon"));
        Assert.Equal(["SHIP"], await ListAsync("?type=FreeShipping"));
        Assert.Equal(["OVER"], await ListAsync("?type=Percentage&status=Expired"));
        (await _shop.Owner.GetAsync("/coupons?sort=Cheapest")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shop.Owner.GetAsync("/coupons?type=Gift")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        var rows = (await _shop.Owner.GetAsync("/coupons")).Ok().Json.GetProperty("items").EnumerateArray()
            .ToDictionary(row => row.GetProperty("code").GetString()!, row => (
                row.GetProperty("uses").GetInt32(), row.GetProperty("discountTotal").GetDecimal(), row.GetProperty("revenue").GetDecimal()));
        Assert.Equal((1, 240m, 960m), rows["EID20"]);
        Assert.Equal((2, 100m, 2400m), rows["SHIP"]); // The delivery that the shop paid for.
        Assert.Equal((0, 0m, 0m), rows["SOON"]);
    }

    [Fact]
    public async Task A_coupon_for_chosen_customers_is_for_nobody_else_and_the_audit_log_names_no_one()
    {
        var (mona, sara) = (await BuyerAsync(code: null), await BuyerAsync(code: null));
        var ids = await _shop.Api.WithDbAsync(db => db.Customers.OrderBy(customer => customer.Id).Select(customer => customer.Id).ToListAsync(Token));

        foreach (var chosen in new int[]?[] { null, [], [999], [ids[0], 999], [.. Enumerable.Range(1, 201)] })
        {
            var refused = await _shop.Owner.PostAsync("/coupons", Eid20 with { OnlyChosenCustomers = true, CustomerIds = chosen });
            refused.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
            Assert.Equal(["customerIds"], refused.Json.GetProperty("errors").EnumerateObject().Select(error => error.Name));
        }

        var created = await CreateAsync(Eid20 with { OnlyChosenCustomers = true, CustomerIds = [ids[0]] });
        Assert.Equal("True", created.Text("onlyChosenCustomers"));
        Assert.Equal([(ids[0], CustomerSignIn.Name)], Chosen(created));
        (await mona.Shopper.ApplyCouponAsync("EID20")).Ok();
        (await sara.Shopper.ApplyCouponAsync("EID20")).Refused(HttpStatusCode.Conflict, "COUPON_NOT_FOR_YOU");

        // The other one instead. The audit log knows of it by the time of the change.
        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var path = $"/coupons/{CatalogSetup.Id(created.Json)}";
        var changed = (await _shop.Owner.PutAsync(path, Eid20 with
        {
            OnlyChosenCustomers = true, CustomerIds = [ids[1]], Version = created.Text("version"),
        })).Ok();
        Assert.Equal([(ids[1], CustomerSignIn.Name)], Chosen(changed));
        Assert.Equal(("WAITING", "COUPON_NOT_FOR_YOU"), await BagCouponAsync(mona.Shopper));
        (await sara.Shopper.ApplyCouponAsync("EID20")).Ok();

        // For everyone again.
        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var open = (await _shop.Owner.PutAsync(path, Eid20 with { Version = changed.Text("version") })).Ok();
        Assert.Equal(("False", 0), (open.Text("onlyChosenCustomers"), Chosen(open).Count));
        Assert.Equal(("APPLIED", null), await BagCouponAsync(mona.Shopper));

        var entries = (await _shop.Api.AuditAsync()).Where(entry => entry.EntityType == nameof(Coupon)).ToList();
        Assert.Equal(3, entries.Count);
        Assert.All(entries, entry =>
        {
            Assert.Contains("customersChangedAt", entry.ChangesJson, StringComparison.Ordinal);
            Assert.DoesNotContain("customerId", entry.ChangesJson, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain(CustomerSignIn.Name, entry.ChangesJson, StringComparison.Ordinal);
        });

        static List<(int, string?)> Chosen(Answer coupon) => [.. coupon.Json.GetProperty("customers").EnumerateArray()
            .Select(customer => (CatalogSetup.Id(customer), customer.GetProperty("name").GetString()))];
    }

    private async Task<Answer> CreateAsync(CouponBody body) => (await _shop.Owner.PostAsync("/coupons", body)).Created();

    private Task<Answer> SwitchAsync(int id, bool isActive, string version) =>
        _shop.Owner.PatchAsync($"/coupons/{id}/active", new { isActive, version });

    private async Task<IEnumerable<string?>> ListAsync(string query) => [.. (await _shop.Owner.GetAsync("/coupons" + query)).Ok()
        .Json.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("code").GetString())];

    private static async Task<(string?, string?)> BagCouponAsync(Shopper shopper)
    {
        var coupon = (await shopper.BagAsync()).Ok().Json.GetProperty("coupon");
        return (coupon.GetProperty("status").GetString(), coupon.GetProperty("problem").GetString());
    }

    /// <summary>A new customer with both products in her bag, 1200 in all.</summary>
    private async Task<Buyer> BuyerAsync(string? code)
    {
        var buyer = await _shop.BuyerAsync($"010{++_phones:00000000}", (_dress, 1), (_scarf, 1));
        if (code is not null)
        {
            (await buyer.Shopper.ApplyCouponAsync(code)).Ok();
        }

        return buyer;
    }

    private async Task<string> OrderAsync(string code) => await (await BuyerAsync(code)).OrderAsync(_shop);
}
