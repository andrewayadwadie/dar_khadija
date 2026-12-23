using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Api.IntegrationTests.Settings;

public sealed class ShippingSettingsTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Return_summaries_round_trip_and_one_language_can_be_cleared()
    {
        const string ar = "يمكنكِ الاسترجاع خلال أسبوع";
        const string en = "Returns within one week";
        var body = new ShippingBody(ReturnSummaryAr: $" {ar} ", ReturnSummaryEn: en)
        {
            Governorates = await CurrentAsync(),
        };

        var saved = (await SaveAsync(body)).Ok().Json.GetProperty("shipping");
        Assert.Equal((ar, en, 2), Summaries(saved));
        Assert.Equal((ar, en, 2), Summaries(await ShippingAsync()));

        (await SaveAsync(body with { ReturnSummaryAr = null })).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        var cleared = (await SaveAsync(body with { Version = 2, ReturnSummaryAr = null })).Ok().Json.GetProperty("shipping");
        Assert.Equal((null, en, 3), Summaries(cleared));
        Assert.Equal((null, en, 3), Summaries(await ShippingAsync()));

        var entries = (await _api.AuditAsync(AuditActions.Updated)).FindAll(entry => entry.EntityType == "SiteSettings");
        Assert.Equal(2, entries.Count);
        Assert.Contains("returnSummaryAr", entries[0].ChangesJson, StringComparison.Ordinal);
        Assert.Contains("returnSummaryEn", entries[0].ChangesJson, StringComparison.Ordinal);
        Assert.Contains("returnSummaryAr", entries[1].ChangesJson, StringComparison.Ordinal);
        Assert.DoesNotContain("returnSummaryEn", entries[1].ChangesJson, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Both_return_summaries_are_validated_before_saving()
    {
        var body = new ShippingBody(ReturnSummaryAr: new string('أ', 301), ReturnSummaryEn: "<b>Returns</b>")
        {
            Governorates = await CurrentAsync(),
        };
        var refused = await SaveAsync(body);
        refused.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        Assert.Equal(["returnSummaryAr", "returnSummaryEn"], refused.Json.GetProperty("errors")
            .EnumerateObject().Select(field => field.Name).Order());
        Assert.Equal((null, null, 1), Summaries(await ShippingAsync()));
    }

    private static (string? Ar, string? En, int Version) Summaries(JsonElement shipping) =>
        (shipping.GetProperty("returnSummaryAr").GetString(), shipping.GetProperty("returnSummaryEn").GetString(),
            shipping.GetProperty("version").GetInt32());

    [Fact]
    public async Task Twenty_seven_governorates_exist_inactive_and_without_a_fee()
    {
        var shipping = await ShippingAsync();
        var governorates = shipping.GetProperty("governorates").EnumerateArray().ToList();

        Assert.Equal(27, governorates.Count);
        Assert.Equal(("القاهرة", "Cairo"), Name(governorates[0]));
        Assert.Equal(("جنوب سيناء", "South Sinai"), Name(governorates[^1]));
        Assert.Equal(Enumerable.Range(1, 27), governorates.Select(governorate => governorate.GetProperty("displayOrder").GetInt32()));
        Assert.All(governorates, governorate =>
        {
            Assert.False(governorate.GetProperty("isActive").GetBoolean());
            Assert.Equal(JsonValueKind.Null, governorate.GetProperty("shippingFee").ValueKind);
            Assert.Equal(JsonValueKind.Null, governorate.GetProperty("deliveryDaysMin").ValueKind);
        });
        Assert.Equal(5, shipping.GetProperty("lowStockThreshold").GetInt32());
        Assert.Equal(JsonValueKind.Null, shipping.GetProperty("freeShippingThreshold").ValueKind);
        Assert.Equal(27, (await _owner.GetAsync("/governorates")).Ok().Json.GetArrayLength());
        Assert.Equal(0, (await _api.ReadPublicAsync("/governorates")).GetArrayLength());
    }

    [Fact]
    public async Task Three_activated_governorates_are_exactly_the_public_list()
    {
        await _api.ReadPublicAsync("/governorates"); // Now the empty list is what the cache holds.
        await _api.ReadPublicAsync("/settings/public");
        var body = await CurrentAsync();
        body[0] = body[0] with { ShippingFee = 50, DeliveryDaysMin = 1, DeliveryDaysMax = 3, IsActive = true }; // Cairo
        body[1] = body[1] with { ShippingFee = 50, DeliveryDaysMin = 1, DeliveryDaysMax = 3, IsActive = true }; // Giza
        body[21] = body[21] with { ShippingFee = 0, DeliveryDaysMin = 1, DeliveryDaysMax = 3, IsActive = true }; // Aswan

        var saved = (await SaveAsync(new ShippingBody(1500, 8) { Governorates = body })).Ok();

        var shipping = saved.Json.GetProperty("shipping");
        Assert.Equal(2, shipping.GetProperty("version").GetInt32());
        Assert.Equal((await _owner.GetAsync("/auth/me")).Text("fullName"), shipping.GetProperty("savedBy").GetString());
        var arabic = (await _api.ReadPublicAsync("/governorates")).EnumerateArray().ToList();
        Assert.Equal(["القاهرة", "الجيزة", "أسوان"], arabic.Select(governorate => governorate.GetProperty("name").GetString()));
        Assert.Equal([50m, 50m, 0m], arabic.Select(governorate => governorate.GetProperty("shippingFee").GetDecimal()));
        Assert.Equal([1, 1, 1], arabic.Select(governorate => governorate.GetProperty("deliveryDaysMin").GetInt32()));
        Assert.Equal([3, 3, 3], arabic.Select(governorate => governorate.GetProperty("deliveryDaysMax").GetInt32()));
        Assert.Equal(
            ["Cairo", "Giza", "Aswan"],
            (await _api.ReadPublicAsync("/governorates?lang=en")).EnumerateArray().Select(governorate => governorate.GetProperty("name").GetString()));

        var settings = await _api.ReadPublicAsync("/settings/public");
        Assert.Equal(1500m, settings.GetProperty("freeShippingThreshold").GetDecimal());
        Assert.Equal(8, settings.GetProperty("lowStockThreshold").GetInt32());
    }

    [Fact]
    public async Task The_order_of_the_list_is_the_order_shoppers_see()
    {
        var body = (await CurrentAsync())
            .Select(governorate => governorate with { ShippingFee = 40, DeliveryDaysMin = 1, DeliveryDaysMax = 2, IsActive = true })
            .ToList();
        (body[0], body[2]) = (body[2], body[0]);

        (await SaveAsync(new ShippingBody { Governorates = body })).Ok();

        var shown = (await _api.ReadPublicAsync("/governorates?lang=en")).EnumerateArray().ToList();
        Assert.Equal(["Alexandria", "Giza", "Cairo"], shown.Take(3).Select(governorate => governorate.GetProperty("name").GetString()));
        var listed = (await ShippingAsync()).GetProperty("governorates").EnumerateArray().ToList();
        Assert.Equal(body.Select(governorate => governorate.Id), listed.Select(governorate => governorate.GetProperty("id").GetInt32()));
    }

    [Fact]
    public async Task A_refused_governorate_saves_nothing_and_each_refused_one_is_named()
    {
        var body = (await CurrentAsync()).ToList();
        body[0] = body[0] with { ShippingFee = 50, DeliveryDaysMin = 1, DeliveryDaysMax = 2, IsActive = true };
        body[4] = body[4] with { IsActive = true };
        body[9] = body[9] with { ShippingFee = 30, IsActive = true };

        var answer = await SaveAsync(new ShippingBody(1500, 9) { Governorates = body });

        answer.Refused(HttpStatusCode.BadRequest, "GOVERNORATE_INCOMPLETE");
        Assert.Equal(
            ["governorates[4].deliveryDaysMax", "governorates[4].deliveryDaysMin", "governorates[4].shippingFee",
             "governorates[9].deliveryDaysMax", "governorates[9].deliveryDaysMin"],
            answer.Json.GetProperty("errors").EnumerateObject().Select(field => field.Name).Order(StringComparer.Ordinal));
        var shipping = await ShippingAsync();
        Assert.Equal(1, shipping.GetProperty("version").GetInt32());
        Assert.Equal(5, shipping.GetProperty("lowStockThreshold").GetInt32());
        Assert.All(shipping.GetProperty("governorates").EnumerateArray(), governorate =>
            Assert.False(governorate.GetProperty("isActive").GetBoolean()));
    }

    [Fact]
    public async Task Clearing_the_fee_of_an_active_governorate_is_refused()
    {
        var body = (await CurrentAsync()).ToList();
        body[1] = body[1] with { ShippingFee = 50, DeliveryDaysMin = 1, DeliveryDaysMax = 2, IsActive = true };
        (await SaveAsync(new ShippingBody { Governorates = body })).Ok();
        body[1] = body[1] with { ShippingFee = null };

        var answer = await SaveAsync(new ShippingBody(Version: 2) { Governorates = body });

        answer.Refused(HttpStatusCode.BadRequest, "GOVERNORATE_INCOMPLETE");
        Assert.Equal(["governorates[1].shippingFee"], answer.Json.GetProperty("errors").EnumerateObject().Select(field => field.Name));
    }

    [Fact]
    public async Task A_missing_extra_or_repeated_governorate_is_refused()
    {
        var body = (await CurrentAsync()).ToList();

        (await SaveAsync(new ShippingBody { Governorates = body[1..] }))
            .Refused(HttpStatusCode.Conflict, "ORDER_OUT_OF_DATE");
        (await SaveAsync(new ShippingBody { Governorates = [.. body, new GovernorateBody(999)] }))
            .Refused(HttpStatusCode.NotFound, "GOVERNORATE_NOT_FOUND");
        (await SaveAsync(new ShippingBody { Governorates = [.. body[1..], body[2]] }))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await SaveAsync(new ShippingBody { Governorates = null }))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal(1, (await ShippingAsync()).GetProperty("version").GetInt32());
    }

    [Theory]
    [InlineData(-1, 5, null, null, "governorates[0].shippingFee")]
    [InlineData(10.555, 5, null, null, "governorates[0].shippingFee")]
    [InlineData(10, 5, 3, 2, "governorates[0].deliveryDaysMax")]
    [InlineData(10, 0, null, null, "lowStockThreshold")]
    [InlineData(10, 51, null, null, "lowStockThreshold")]
    public async Task Values_outside_the_limits_are_refused_and_name_the_field(
        double fee, int lowStock, int? min, int? max, string field)
    {
        var body = (await CurrentAsync()).ToList();
        body[0] = body[0] with { ShippingFee = (decimal)fee, DeliveryDaysMin = min, DeliveryDaysMax = max };

        var answer = await SaveAsync(new ShippingBody(LowStockThreshold: lowStock) { Governorates = body });

        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(answer.Json.GetProperty("errors").TryGetProperty(field, out _), answer.Body);
    }

    [Fact]
    public async Task A_free_shipping_threshold_must_be_more_than_zero()
    {
        var answer = await SaveAsync(new ShippingBody(FreeShippingThreshold: 0) { Governorates = await CurrentAsync() });

        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(answer.Json.GetProperty("errors").TryGetProperty("freeShippingThreshold", out _), answer.Body);
    }

    [Fact]
    public async Task An_old_version_is_refused_and_nothing_is_saved()
    {
        var body = await CurrentAsync();
        (await SaveAsync(new ShippingBody(LowStockThreshold: 7) { Governorates = body })).Ok();

        (await SaveAsync(new ShippingBody(LowStockThreshold: 9) { Governorates = body }))
            .Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");

        Assert.Equal(7, (await ShippingAsync()).GetProperty("lowStockThreshold").GetInt32());
    }

    [Fact]
    public async Task Removing_the_free_shipping_threshold_hides_it()
    {
        var body = await CurrentAsync();
        (await SaveAsync(new ShippingBody(1500) { Governorates = body })).Ok();
        await _api.ReadPublicAsync("/settings/public");

        (await SaveAsync(new ShippingBody(Version: 2) { Governorates = body })).Ok();

        var settings = await _api.ReadPublicAsync("/settings/public");
        Assert.Equal(JsonValueKind.Null, settings.GetProperty("freeShippingThreshold").ValueKind);
    }

    /// <summary>T006 of 011: the limits of FR-011 and FR-011a, only for admins.</summary>
    [Fact]
    public async Task The_order_limits_begin_at_20000_and_three_and_are_saved_with_the_tab()
    {
        Assert.Equal((20_000m, 3), Limits(await ShippingAsync()));
        var body = await CurrentAsync();

        var saved = (await SaveAsync(new ShippingBody(MaxOrderTotal: 7500.50m, MaxOpenOrders: 5) { Governorates = body })).Ok();

        Assert.Equal((7500.50m, 5), Limits(saved.Json.GetProperty("shipping")));
        (await SaveAsync(new ShippingBody(Version: 1, MaxOrderTotal: 1, MaxOpenOrders: 1) { Governorates = body }))
            .Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        Assert.Equal((7500.50m, 5), Limits(await ShippingAsync()));

        (await SaveAsync(new ShippingBody(Version: 2, MaxOrderTotal: null) { Governorates = body })).Ok();
        Assert.Equal((null, 3), Limits(await ShippingAsync()));
        Assert.DoesNotContain("maxO", (await _api.ReadPublicAsync("/settings/public")).GetRawText(), StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData(0, 3, "maxOrderTotal")]
    [InlineData(-1, 3, "maxOrderTotal")]
    [InlineData(10.555, 3, "maxOrderTotal")]
    [InlineData(100, 0, "maxOpenOrders")]
    [InlineData(100, 21, "maxOpenOrders")]
    [InlineData(100, 300, "maxOpenOrders")]
    public async Task Order_limits_outside_their_range_are_refused_and_name_the_field(double maxTotal, int maxOpen, string field)
    {
        var answer = await SaveAsync(
            new ShippingBody(MaxOrderTotal: (decimal)maxTotal, MaxOpenOrders: maxOpen) { Governorates = await CurrentAsync() });

        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal([field], answer.Json.GetProperty("errors").EnumerateObject().Select(error => error.Name));
    }

    private static (decimal? MaxTotal, int MaxOpen) Limits(JsonElement shipping) =>
        (shipping.GetProperty("maxOrderTotal") is { ValueKind: JsonValueKind.Number } most ? most.GetDecimal() : null,
            shipping.GetProperty("maxOpenOrders").GetInt32());

    private static (string?, string?) Name(JsonElement governorate) =>
        (governorate.GetProperty("nameAr").GetString(), governorate.GetProperty("nameEn").GetString());

    private async Task<JsonElement> ShippingAsync() => (await _owner.GetAsync("/settings")).Ok().Json.GetProperty("shipping");

    /// <summary>Every governorate as it is now, ready to send back.</summary>
    private async Task<GovernorateBody[]> CurrentAsync() =>
    [
        .. (await ShippingAsync()).GetProperty("governorates").EnumerateArray().Select(governorate => new GovernorateBody(
            governorate.GetProperty("id").GetInt32(),
            governorate.GetProperty("shippingFee") is { ValueKind: JsonValueKind.Number } fee ? fee.GetDecimal() : null,
            governorate.GetProperty("deliveryDaysMin") is { ValueKind: JsonValueKind.Number } min ? min.GetInt32() : null,
            governorate.GetProperty("deliveryDaysMax") is { ValueKind: JsonValueKind.Number } max ? max.GetInt32() : null,
            governorate.GetProperty("isActive").GetBoolean())),
    ];

    private Task<Answer> SaveAsync(ShippingBody body) => _owner.PutAsync("/settings/shipping", body);
}
