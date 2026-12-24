using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Promotions;

/// <summary>T050 (012, US5, FR-005a): many codes that work once each are one coupon.</summary>
public sealed class CouponBatchTests(Backing backing) : IAsyncLifetime
{
    private const string AnyCode = @"\ARMD-[A-HJKMNP-Z2-9]{6}\z";

    private OrderSetup _shop = null!;
    private int _dress;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>50 codes for 20% off everything.</summary>
    private CouponBody Batch => new(_shop.Api.Clock.UtcNow.AddDays(-1)) { Code = null, Name = "Ramadan", CodePrefix = " rmd ", CodesCount = 50 };

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        (_, _dress) = await _shop.Catalog.StockedAsync(40);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Fifty_codes_are_one_row_with_one_audit_entry_and_a_file_of_all_of_them()
    {
        var created = await CreateAsync(Batch);
        var id = CatalogSetup.Id(created.Json);
        Assert.Equal(("", "RMD", "50", "Active"), (
            created.Text("code"), created.Text("codePrefix"), created.Text("codesCount"), created.Text("status")));

        var codes = await CodesAsync(id);
        Assert.Equal(50, codes.Distinct().Count());
        Assert.All(codes, code => Assert.Matches(AnyCode, code));

        await OrderAsync("01055550001", codes[7]);
        foreach (var query in new[] { "", $"?q={codes[31].ToLowerInvariant()}", "?q=RMD-" })
        {
            var row = Assert.Single((await _shop.Owner.GetAsync("/coupons" + query)).Ok().Json.GetProperty("items").EnumerateArray());
            Assert.Equal((id, "RMD", 50, 1), (
                CatalogSetup.Id(row), row.GetProperty("codePrefix").GetString(), row.GetProperty("codesCount").GetInt32(), row.GetProperty("uses").GetInt32()));
        }

        var order = Assert.Single(await _shop.OrdersAsync());
        var page = (await _shop.Owner.GetAsync($"/coupons/{id}/codes?page=1&pageSize=20")).Ok().Json;
        Assert.Equal((50, 20), (page.GetProperty("total").GetInt32(), page.GetProperty("items").GetArrayLength()));
        Assert.Equal(codes[..20], page.GetProperty("items").EnumerateArray().Select(row => row.GetProperty("code").GetString()!));
        var used = page.GetProperty("items")[7];
        Assert.Equal((order.Id, order.Number), (used.GetProperty("orderId").GetInt32(), used.GetProperty("orderNumber").GetString()));
        Assert.Equal(JsonValueKind.Null, page.GetProperty("items")[8].GetProperty("orderNumber").ValueKind);

        var file = (await _shop.Owner.PostAsync($"/coupons/{id}/codes/export")).Ok();
        var lines = file.Body.Trim('\uFEFF').TrimEnd().Split("\r\n");
        Assert.Equal(["الكود,رقم الطلب", .. codes.Select((code, index) => index == 7 ? $"{code},{order.Number}" : $"{code},")], lines);

        var entries = (await _shop.Api.AuditAsync()).Where(entry => entry.EntityType.StartsWith(nameof(Coupon), StringComparison.Ordinal)).ToList();
        Assert.Equal([(AuditActions.Created, $"{id}"), ("CouponCodesExported", $"{id}")], entries.Select(entry => (entry.Action, entry.EntityId)));
        Assert.Equal("""{"count":{"new":50},"codePrefix":{"new":"RMD"}}""", entries[1].ChangesJson);
        Assert.All(entries, entry => Assert.DoesNotContain(codes[0], entry.ChangesJson, StringComparison.Ordinal));
    }

    [Fact]
    public async Task A_batch_has_up_to_a_thousand_codes()
    {
        var id = CatalogSetup.Id((await CreateAsync(Batch with { CodesCount = 1000 })).Json);

        Assert.Equal(1000, (await CodesAsync(id)).Distinct().Count());
    }

    [Fact]
    public async Task What_does_not_fit_a_batch_is_refused_at_its_field()
    {
        (CouponBody Body, string Field)[] refused =
        [
            (Batch with { CodesCount = 0 }, "codesCount"),
            (Batch with { CodesCount = 1001 }, "codesCount"),
            (Batch with { CodesCount = null }, "codesCount"),
            (Batch with { CodePrefix = "R" }, "codePrefix"),
            (Batch with { CodePrefix = null }, "codePrefix"),
            (Batch with { CodePrefix = "RAMADAN-KAREEM-27" }, "codePrefix"),
            (Batch with { UsageLimit = 10 }, "usageLimit"),
            (Batch with { Code = "EID20" }, "code"),
        ];

        foreach (var (body, field) in refused)
        {
            var answer = await _shop.Owner.PostAsync("/coupons", body);

            answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
            Assert.Equal([field], answer.Json.GetProperty("errors").EnumerateObject().Select(error => error.Name));
        }

        Assert.Equal(0, await _shop.Api.WithDbAsync(db => db.CouponCodes.CountAsync(Token)));
    }

    [Fact]
    public async Task Each_code_works_once_and_the_limit_of_a_customer_counts_over_all_of_them()
    {
        var once = await CodesAsync(CatalogSetup.Id((await CreateAsync(Batch with { CodesCount = 3, PerCustomerLimit = 1 })).Json));
        var many = await CodesAsync(CatalogSetup.Id((await CreateAsync(Batch with { CodesCount = 2, CodePrefix = "VIP" })).Json));
        var mona = await OrderAsync("01055550001", once[0]);
        var sara = await _shop.BuyerAsync("01055550002", (_dress, 1));
        (await mona.Shopper.AddAsync(_dress)).Ok();

        (await sara.Shopper.ApplyCouponAsync(once[0])).Refused(HttpStatusCode.Conflict, "COUPON_USED_UP");
        (await mona.Shopper.ApplyCouponAsync(once[1])).Refused(HttpStatusCode.Conflict, "COUPON_CUSTOMER_LIMIT");
        (await sara.Shopper.ApplyCouponAsync(once[1])).Ok();

        foreach (var code in many)
        {
            (await mona.Shopper.ApplyCouponAsync(code)).Ok();
            await mona.OrderAsync(_shop);
            (await mona.Shopper.AddAsync(_dress)).Ok();
        }

        var row = (await _shop.Owner.GetAsync("/coupons?status=Exhausted")).Ok().Json.GetProperty("items");
        Assert.Equal("VIP", Assert.Single(row.EnumerateArray()).GetProperty("codePrefix").GetString());
    }

    [Fact]
    public async Task Its_rules_change_and_stop_for_every_code_together()
    {
        var created = await CreateAsync(Batch with { CodesCount = 3 });
        var path = $"/coupons/{CatalogSetup.Id(created.Json)}";
        var codes = await CodesAsync(CatalogSetup.Id(created.Json));
        var body = new CouponBody(_shop.Api.Clock.UtcNow.AddDays(-1)) { Code = null, Name = "Ramadan", Value = 50, Version = created.Text("version") };

        (await _shop.Owner.PutAsync(path, body with { Code = "EID20" })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        var changed = (await _shop.Owner.PutAsync(path, body)).Ok();
        Assert.Equal(("RMD", "3", "50.00"), (changed.Text("codePrefix"), changed.Text("codesCount"), changed.Text("value")));
        Assert.Equal(codes, await CodesAsync(CatalogSetup.Id(created.Json)));

        await OrderAsync("01055550001", codes[0]);
        Assert.Equal("Archived", (await _shop.Owner.DeleteAsync(path)).Ok().Text("result"));
        var sara = await _shop.BuyerAsync("01055550002", (_dress, 1));
        (await sara.Shopper.ApplyCouponAsync(codes[1])).Refused(HttpStatusCode.Conflict, "COUPON_INVALID");
        Assert.Equal(3, (await _shop.Owner.GetAsync($"{path}/codes")).Ok().Json.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task A_coupon_with_one_code_has_no_list_of_codes()
    {
        var id = CatalogSetup.Id((await CreateAsync(Batch with { Code = "EID20", CodePrefix = null, CodesCount = null })).Json);

        (await _shop.Owner.GetAsync($"/coupons/{id}/codes")).Refused(HttpStatusCode.NotFound, "COUPON_NOT_FOUND");
        (await _shop.Owner.PostAsync($"/coupons/{id}/codes/export")).Refused(HttpStatusCode.NotFound, "COUPON_NOT_FOUND");
    }

    private async Task<Answer> CreateAsync(CouponBody body) => (await _shop.Owner.PostAsync("/coupons", body)).Created();

    /// <summary>In the order they were drawn.</summary>
    private Task<List<string>> CodesAsync(int coupon) => _shop.Api.WithDbAsync(db => db.CouponCodes
        .Where(code => code.CouponId == coupon).OrderBy(code => code.Id).Select(code => code.Code).ToListAsync(Token));

    private async Task<Buyer> OrderAsync(string phone, string code)
    {
        var buyer = await _shop.BuyerAsync(phone, (_dress, 1));
        (await buyer.Shopper.ApplyCouponAsync(code)).Ok();
        await buyer.OrderAsync(_shop);
        return buyer;
    }
}
