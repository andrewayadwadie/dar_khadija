using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Promotions;

/// <summary>T012: an admin creates coupons and finds them in the list (012, US1).</summary>
public sealed class ManageCouponsTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _manager = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private DateTime Now => _api.Clock.UtcNow;

    private CouponBody Eid20 => new(Now.AddDays(1));

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        await _api.AddAdminAsync("manager@example.com", AdminRole.Manager);
        _manager = await _api.SignInAsync("manager@example.com");
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_coupon_with_every_field_is_scheduled_first_and_active_later()
    {
        var catalog = await CatalogSetup.StartAsync(_manager);
        var children = CatalogSetup.Id((await _manager.PostAsync(
            "/categories", new CategoryBody("سهرة", "Evening", ParentId: catalog.CategoryId))).Ok().Json);
        var dress = CatalogSetup.Id(await catalog.CreateAsync());

        var created = (await _manager.PostAsync("/coupons", Eid20 with
        {
            Code = " eid٢٠ ",
            TitleAr = "عرض العيد",
            TitleEn = "Eid offer",
            DescriptionAr = "على فساتين السهرة",
            DescriptionEn = "On evening dresses",
            MaxDiscount = 300,
            MinSubtotal = 1000,
            MinItems = 2,
            EndsAt = Now.AddDays(5),
            UsageLimit = 500,
            PerCustomerLimit = 1,
            FirstOrderOnly = true,
            ExcludeSaleItems = true,
            Scope = "Categories",
            CategoryIds = [children, catalog.CategoryId],
            ExcludedProductIds = [dress],
        })).Created().Json;

        var id = CatalogSetup.Id(created);
        var read = (await _manager.GetAsync($"/coupons/{id}")).Ok();
        Assert.Equal(created.GetRawText(), read.Json.GetRawText());
        Assert.Equal(
            ("Eid offer", "EID20", "", "1", "عرض العيد", "On evening dresses"),
            (read.Text("name"), read.Text("code"), read.Text("codePrefix"), read.Text("codesCount"), read.Text("titleAr"), read.Text("descriptionEn")));
        Assert.Equal(("Percentage", 20m, 300m, 1000m, 2), (read.Text("type"), Number(read, "value"), Number(read, "maxDiscount"),
            Number(read, "minSubtotal"), (int)Number(read, "minItems")));
        Assert.Equal((500m, 1m, "True", "True", "True"), (Number(read, "usageLimit"), Number(read, "perCustomerLimit"),
            read.Text("firstOrderOnly"), read.Text("excludeSaleItems"), read.Text("isActive")));
        Assert.Equal((Now.AddDays(1), Now.AddDays(5)), (Time(read, "startsAt"), Time(read, "endsAt")));
        Assert.Equal(("Scheduled", 0m, "False"), (read.Text("status"), Number(read, "uses"), read.Text("isUsed")));
        Assert.Equal(16, read.Text("version")!.Length);

        Assert.Equal("Categories", read.Text("scope"));
        Assert.Equal(
            [("Dresses", null, false), ("Evening", "Dresses", false)],
            read.Json.GetProperty("categories").EnumerateArray().Select(category => (
                category.GetProperty("nameEn").GetString(), category.GetProperty("parentNameEn").GetString(),
                category.GetProperty("isDeleted").GetBoolean())).Order());
        Assert.Equal(0, read.Json.GetProperty("products").GetArrayLength());
        var excluded = Assert.Single(read.Json.GetProperty("excludedProducts").EnumerateArray());
        Assert.Equal((dress, "Evening dress"), (CatalogSetup.Id(excluded), excluded.GetProperty("nameEn").GetString()));

        Assert.Equal("Active", await StatusAfterAsync(days: 1));
        Assert.Equal("Expired", await StatusAfterAsync(days: 4));

        async Task<string?> StatusAfterAsync(int days)
        {
            _api.Clock.Advance(TimeSpan.FromDays(days));
            (await _manager.RefreshAsync()).Ok(); // Her access token lasts minutes only.
            return (await _manager.GetAsync($"/coupons/{id}")).Ok().Text("status");
        }
    }

    [Fact]
    public async Task Each_refusal_names_its_field_and_saves_nothing()
    {
        (CouponBody Body, string Field)[] refused =
        [
            (Eid20 with { Code = "E" }, "code"),
            (Eid20 with { Code = null }, "code"),
            (Eid20 with { Code = "خصم20" }, "code"),
            (Eid20 with { Name = " " }, "name"),
            (Eid20 with { TitleAr = "عرض" }, "titleEn"),
            (Eid20 with { Value = 120 }, "value"),
            (Eid20 with { Value = null }, "value"),
            (Eid20 with { Type = "FreeShipping" }, "value"),
            (Eid20 with { Type = "FixedAmount", MaxDiscount = 50 }, "maxDiscount"),
            (Eid20 with { EndsAt = Now }, "endsAt"),
            (new CouponBody(default(DateTime)), "startsAt"),
            (Eid20 with { Scope = "Categories" }, "categoryIds"),
            (Eid20 with { Scope = "Categories", CategoryIds = [999] }, "categoryIds"),
            (Eid20 with { Scope = "Products", ProductIds = [999] }, "productIds"),
            (Eid20 with { ExcludedProductIds = [999] }, "excludedProductIds"),
        ];

        foreach (var (body, field) in refused)
        {
            var answer = await _manager.PostAsync("/coupons", body);

            answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
            Assert.Equal([field], answer.Json.GetProperty("errors").EnumerateObject().Select(error => error.Name));
        }

        (await _manager.PostAsync("/coupons", Eid20 with { Type = "Gift" })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal(0, await _api.WithDbAsync(db => db.Coupons.CountAsync(Token)));
    }

    [Fact]
    public async Task A_code_exists_once_however_it_is_typed_and_also_after_its_coupon_was_archived()
    {
        (await _manager.PostAsync("/coupons", Eid20)).Created();

        await RefusedAsync("eid20");
        await RefusedAsync(" EID ٢٠");
        await _api.SaveAsync(async db =>
        {
            (await db.Coupons.SingleAsync(Token)).Archive(Now);
            return await db.SaveChangesAsync(Token);
        });
        await RefusedAsync("EID20");
        (await _manager.PostAsync("/coupons", Eid20 with { Code = "EID-20" })).Created();

        async Task RefusedAsync(string code)
        {
            var answer = await _manager.PostAsync("/coupons", Eid20 with { Code = code });
            answer.Refused(HttpStatusCode.Conflict, "COUPON_CODE_TAKEN");
            Assert.True(answer.Json.GetProperty("errors").TryGetProperty("code", out _));
        }
    }

    [Fact]
    public async Task A_generated_code_is_free_and_can_be_saved()
    {
        var code = (await _manager.GetAsync("/coupons/new-code")).Ok().Text("code")!;

        Assert.Matches(@"\ADK-[A-HJKMNP-Z2-9]{6}\z", code);
        Assert.NotEqual(code, (await _manager.GetAsync("/coupons/new-code")).Ok().Text("code"));
        Assert.Equal(code, (await _manager.PostAsync("/coupons", Eid20 with { Code = code })).Created().Text("code"));
    }

    [Fact]
    public async Task The_list_is_newest_first_and_can_be_searched_and_filtered()
    {
        await CreateAsync(new CouponBody(Now.AddDays(-1)) { Code = "SUMMER", Name = "100%_cotton" });
        await CreateAsync(Eid20 with { MaxDiscount = 300, UsageLimit = 500 });
        await CreateAsync(new CouponBody(Now.AddDays(-1)) { Code = "OFF-1", Name = "Stopped", IsActive = false });
        await CreateAsync(new CouponBody(Now.AddDays(-3)) { Code = "SPRING", Name = "Spring", EndsAt = Now.AddDays(-1), Type = "FreeShipping", Value = null });
        var archived = await CreateAsync(new CouponBody(Now.AddDays(-1)) { Code = "OLD-1", Name = "Old" });
        await _api.SaveAsync(async db =>
        {
            (await db.Coupons.SingleAsync(coupon => coupon.Id == archived, Token)).Archive(Now);
            return await db.SaveChangesAsync(Token);
        });

        Assert.Equal([("SPRING", "Expired"), ("OFF-1", "Disabled"), ("EID20", "Scheduled"), ("SUMMER", "Active")], await ListAsync(""));
        Assert.Equal([("OLD-1", "Archived")], await ListAsync("?status=Archived"));
        Assert.Equal([("EID20", "Scheduled")], await ListAsync("?status=Scheduled"));
        Assert.Equal([], await ListAsync("?status=Exhausted"));
        Assert.Equal([("EID20", "Scheduled")], await ListAsync("?q=eid%20%D9%A2"));
        Assert.Equal([("SPRING", "Expired")], await ListAsync("?q=spring"));
        Assert.Equal([("SUMMER", "Active")], await ListAsync($"?q={Uri.EscapeDataString("100%_c")}"));
        Assert.Equal([], await ListAsync($"?q={Uri.EscapeDataString("%")}zz"));
        Assert.Equal([("OFF-1", "Disabled")], await ListAsync("?page=2&pageSize=1"));

        var row = (await _manager.GetAsync("/coupons?q=EID20")).Ok().Json.GetProperty("items")[0];
        Assert.Equal((20m, 300m, 500, 0), (row.GetProperty("value").GetDecimal(), row.GetProperty("maxDiscount").GetDecimal(),
            row.GetProperty("usageLimit").GetInt32(), row.GetProperty("uses").GetInt32()));
        (await _manager.GetAsync("/coupons?status=Broken")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _manager.GetAsync("/coupons?page=0")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        async Task<IEnumerable<(string?, string?)>> ListAsync(string query) => (await _manager.GetAsync("/coupons" + query)).Ok()
            .Json.GetProperty("items").EnumerateArray()
            .Select(item => (item.GetProperty("code").GetString(), item.GetProperty("status").GetString())).ToList();
    }

    [Fact]
    public async Task Creating_leaves_one_audit_entry_with_what_was_chosen()
    {
        var catalog = await CatalogSetup.StartAsync(_manager);
        var dress = CatalogSetup.Id(await catalog.CreateAsync());
        await CreateAsync(Eid20 with { Scope = "Products", ProductIds = [dress] });

        var entry = Assert.Single(await _api.AuditAsync(), found => found.EntityType == nameof(Coupon));

        Assert.Equal(AuditActions.Created, entry.Action);
        var changes = JsonElement.Parse(entry.ChangesJson!);
        Assert.Equal($"[{dress}]", changes.GetProperty("productIds").GetProperty("new").GetString());
        Assert.Equal(("EID20", "Percentage"), (changes.GetProperty("code").GetProperty("new").GetString(), changes.GetProperty("type").GetProperty("new").GetString()));
    }

    [Fact]
    public async Task A_category_or_product_that_was_deleted_since_is_still_named()
    {
        var catalog = await CatalogSetup.StartAsync(_manager);
        var dress = CatalogSetup.Id(await catalog.CreateAsync());
        var coupon = await CreateAsync(Eid20 with { Scope = "Products", ProductIds = [dress] });
        (await _manager.DeleteAsync($"/products/{dress}")).Ok();

        var product = Assert.Single((await _manager.GetAsync($"/coupons/{coupon}")).Ok().Json.GetProperty("products").EnumerateArray());

        Assert.Equal((dress, "Evening dress", true), (CatalogSetup.Id(product), product.GetProperty("nameEn").GetString(), product.GetProperty("isDeleted").GetBoolean()));
        // It cannot be chosen again.
        (await _manager.PostAsync("/coupons", Eid20 with { Code = "EID21", Scope = "Products", ProductIds = [dress] }))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task The_orders_staff_have_no_access_and_an_unknown_coupon_is_not_found()
    {
        await _api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        var staff = await _api.SignInAsync("staff@example.com");

        (await staff.GetAsync("/coupons")).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await staff.PostAsync("/coupons", Eid20)).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await _manager.GetAsync("/coupons/999")).Refused(HttpStatusCode.NotFound, "COUPON_NOT_FOUND");
    }

    private static decimal Number(Answer answer, string name) => answer.Json.GetProperty(name).GetDecimal();

    private static DateTime Time(Answer answer, string name) => answer.Json.GetProperty(name).GetDateTime().ToUniversalTime();

    private async Task<int> CreateAsync(CouponBody body) => CatalogSetup.Id((await _manager.PostAsync("/coupons", body)).Created().Json);
}
