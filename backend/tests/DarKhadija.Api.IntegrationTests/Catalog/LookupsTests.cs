using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T009: every lookup kind through the API (FR-003). Deleting comes with US4.</summary>
public sealed class LookupsTests(Backing backing) : IAsyncLifetime
{
    private readonly StorefrontSpy _storefront = new();
    private AdminApi _api = null!;
    private Browser _owner = null!;

    /// <summary>Kind, how many it starts with, where a new item goes (a size: last of its group), and one to add.</summary>
    public static TheoryData<string, int, int, LookupBody> Kinds() => new()
    {
        { "product-types", 5, 6, new LookupBody("بلوزة", "Blouse") },
        { "age-groups", 4, 5, new LookupBody("رضيعات", "Babies", MinAge: 0, MaxAge: 2) },
        { "colors", 10, 11, new LookupBody("فيروزي", "Turquoise", Hex: "#40E0D0") },
        { "sizes", 15, 8, new LookupBody(Code: "4xl", Group: "Clothing") },
        { "tags", 0, 1, new LookupBody("مجموعة رمضان", "Ramadan collection") },
        { "materials", 8, 9, new LookupBody("دانتيل", "Lace") },
        { "occasions", 5, 6, new LookupBody("خطوبة", "Engagement") },
        { "seasons", 4, 5, new LookupBody("كل المواسم", "All seasons") },
        { "fits", 3, 4, new LookupBody("فضفاض جداً", "Oversized") },
    };

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: _storefront.Use);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task The_defaults_are_there_in_order()
    {
        var colors = await ListAsync("colors");
        Assert.Equal(("أسود", "Black", "black", "#000000"), (Text(colors[0], "nameAr"), Text(colors[0], "nameEn"), Text(colors[0], "slug"), Text(colors[0], "hex")));
        Assert.Equal(Enumerable.Range(1, 10), colors.Select(color => color.GetProperty("displayOrder").GetInt32()));

        var sizes = await ListAsync("sizes");
        Assert.Equal(["XS", "S", "M", "L", "XL", "XXL", "3XL", "36", "37", "38", "39", "40", "41", "42", "OS"], sizes.Select(size => Text(size, "code")));
        Assert.Equal("Shoes", Text(sizes[7], "group"));

        var ages = await ListAsync("age-groups");
        Assert.Equal((18, JsonValueKind.Null), (ages[0].GetProperty("minAge").GetInt32(), ages[0].GetProperty("maxAge").ValueKind));
        Assert.Equal(["women", "teens", "girls", "kids"], ages.Select(age => Text(age, "slug")));
    }

    [Theory]
    [MemberData(nameof(Kinds))]
    public async Task Each_kind_can_be_added_changed_and_turned_off(string kind, int defaults, int place, LookupBody body)
    {
        Assert.Equal(defaults, (await ListAsync(kind)).Count);
        var created = await AuditCountAsync(AuditActions.Created);

        var added = (await _owner.PostAsync($"/lookups/{kind}", body)).Ok().Json;

        Assert.Equal(place, added.GetProperty("displayOrder").GetInt32()); // Last.
        Assert.True(added.GetProperty("isActive").GetBoolean());
        Assert.Equal(created + 1, await AuditCountAsync(AuditActions.Created));
        Assert.Contains("catalog", _storefront.Tags);

        _storefront.Clear();
        var id = added.GetProperty("id").GetInt32();
        var changed = (await _owner.PutAsync($"/lookups/{kind}/{id}", body with { IsActive = false })).Ok().Json;

        Assert.False(changed.GetProperty("isActive").GetBoolean());
        Assert.Equal(defaults + 1, (await ListAsync(kind)).Count); // Still listed, so it stays on its products.
        Assert.Contains("catalog", _storefront.Tags);
    }

    [Fact]
    public async Task A_new_item_gets_a_slug_from_its_English_name_or_the_next_free_number()
    {
        var first = (await _owner.PostAsync("/lookups/tags", new LookupBody("جديد", "New In"))).Ok();
        var second = (await _owner.PostAsync("/lookups/tags", new LookupBody("وصل حديثاً", "New in"))).Ok();

        Assert.Equal("new-in", first.Text("slug"));
        Assert.Equal("new-in-2", second.Text("slug"));
    }

    [Fact]
    public async Task A_typed_slug_that_is_taken_is_refused()
    {
        (await _owner.PostAsync("/lookups/colors", new LookupBody("أسود فاحم", "Jet black", "black", Hex: "#0A0A0A")))
            .Refused(HttpStatusCode.Conflict, "SLUG_TAKEN");

        var rose = (await ListAsync("colors")).Single(color => Text(color, "slug") == "rose");
        (await _owner.PutAsync($"/lookups/colors/{rose.GetProperty("id").GetInt32()}",
            new LookupBody("وردي", "Rose", "black", Hex: "#E8A0B4"))).Refused(HttpStatusCode.Conflict, "SLUG_TAKEN");
        // Keeping its own slug is not taking someone else's.
        (await _owner.PutAsync($"/lookups/colors/{rose.GetProperty("id").GetInt32()}",
            new LookupBody("وردي فاتح", "Light rose", "rose", Hex: "#F4C2D0"))).Ok();
    }

    [Fact]
    public async Task A_size_code_is_unique_within_its_group_only()
    {
        (await _owner.PostAsync("/lookups/sizes", new LookupBody(Code: " m ", Group: "Clothing")))
            .Refused(HttpStatusCode.Conflict, "SIZE_TAKEN");

        var bagSize = (await _owner.PostAsync("/lookups/sizes", new LookupBody(Code: "m", Group: "Bags"))).Ok();

        Assert.Equal(("M", "Bags", 1), (bagSize.Text("code"), bagSize.Text("group"), bagSize.Json.GetProperty("displayOrder").GetInt32()));
    }

    [Fact]
    public async Task The_order_is_saved_and_must_name_every_item_once()
    {
        var ids = (await ListAsync("seasons")).Select(season => season.GetProperty("id").GetInt32()).ToList();
        ids.Reverse();

        (await _owner.PutAsync("/lookups/seasons/order", new LookupOrderBody(ids))).Ok();

        Assert.Equal(["winter", "autumn", "summer", "spring"], (await ListAsync("seasons")).Select(season => Text(season, "slug")));
        Assert.Contains("catalog", _storefront.Tags);

        (await _owner.PutAsync("/lookups/seasons/order", new LookupOrderBody(ids[1..])))
            .Refused(HttpStatusCode.Conflict, "ORDER_OUT_OF_DATE");
        (await _owner.PutAsync("/lookups/seasons/order", new LookupOrderBody([.. ids, ids[0]])))
            .Refused(HttpStatusCode.Conflict, "ORDER_OUT_OF_DATE");
        Assert.Equal("winter", Text((await ListAsync("seasons"))[0], "slug"));
    }

    [Fact]
    public async Task An_unknown_kind_or_item_is_not_found()
    {
        (await _owner.GetAsync("/lookups/flavours")).Refused(HttpStatusCode.NotFound, "LOOKUP_KIND_NOT_FOUND");
        (await _owner.PostAsync("/lookups/flavours", new LookupBody("فانيليا", "Vanilla")))
            .Refused(HttpStatusCode.NotFound, "LOOKUP_KIND_NOT_FOUND");
        (await _owner.PutAsync("/lookups/fits/999", new LookupBody("عادي", "Regular")))
            .Refused(HttpStatusCode.NotFound, "LOOKUP_NOT_FOUND");
    }

    public static TheoryData<string, LookupBody, string> Refusals() => new()
    {
        { "fits", new LookupBody(new string('ع', 81), "Regular") , "nameAr" },
        { "fits", new LookupBody("عادي", new string('a', 81)), "nameEn" },
        { "fits", new LookupBody("عادي", null), "nameEn" },
        { "fits", new LookupBody("عادي", "Regular", new string('a', 201)), "slug" },
        { "fits", new LookupBody("عادي", "Regular", "Not A Slug"), "slug" },
        { "colors", new LookupBody("أزرق", "Blue"), "hex" },
        { "colors", new LookupBody("أزرق", "Blue", Hex: "blue"), "hex" },
        { "tags", new LookupBody("وسم", "Label", Hex: "#000000"), "hex" },
        { "age-groups", new LookupBody("كبار", "Seniors", MinAge: 70, MaxAge: 60), "maxAge" },
        { "materials", new LookupBody("قطن", "Cotton", MinAge: 3), "minAge" },
        { "sizes", new LookupBody(Code: "M"), "group" },
        { "sizes", new LookupBody(Code: "TOO-LONG-CODE", Group: "Clothing"), "code" },
        { "sizes", new LookupBody("مقاس", "Size", Code: "M", Group: "Clothing"), "nameAr" },
        { "seasons", new LookupBody("صيف", "Summer", Code: "S"), "code" },
    };

    [Theory]
    [MemberData(nameof(Refusals))]
    public async Task A_wrong_value_is_refused_and_names_its_field(string kind, LookupBody body, string field)
    {
        var answer = await _owner.PostAsync($"/lookups/{kind}", body);

        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(answer.Json.GetProperty("errors").TryGetProperty(field, out _), answer.Body);
    }

    [Fact]
    public async Task Orders_staff_can_look_but_not_change_and_a_manager_can_change()
    {
        await _api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        await _api.AddAdminAsync("manager@example.com", AdminRole.Manager);
        var staff = await _api.SignInAsync("staff@example.com");
        var manager = await _api.SignInAsync("manager@example.com");

        (await staff.GetAsync("/lookups/colors")).Ok();
        (await staff.PostAsync("/lookups/tags", new LookupBody("وسم", "Label"))).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await manager.PostAsync("/lookups/tags", new LookupBody("وسم", "Label"))).Ok();
    }

    private async Task<List<JsonElement>> ListAsync(string kind) =>
        [.. (await _owner.GetAsync($"/lookups/{kind}")).Ok().Json.EnumerateArray()];

    private async Task<int> AuditCountAsync(string action) => (await _api.AuditAsync(action)).Count;

    private static string? Text(JsonElement item, string name) => item.GetProperty(name).GetString();
}
