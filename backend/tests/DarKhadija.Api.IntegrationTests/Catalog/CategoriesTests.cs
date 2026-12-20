using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T015: the category tree through the API (US1: FR-001, FR-001a, FR-002, FR-011).</summary>
public sealed class CategoriesTests(Backing backing) : IAsyncLifetime
{
    private readonly StorefrontSpy _storefront = new();
    private AdminApi _api = null!;
    private Browser _owner = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: _storefront.Use);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_new_category_gets_a_unique_slug_that_can_be_edited()
    {
        var first = (await _owner.PostAsync("/categories", new CategoryBody("فساتين", "Evening Dresses"))).Ok();
        var second = (await _owner.PostAsync("/categories", new CategoryBody("فساتين سهرة", "Evening dresses"))).Ok();

        Assert.Equal(("evening-dresses", "evening-dresses-2"), (first.Text("slug"), second.Text("slug")));
        Assert.Equal((8, true, 1, 2), (first.Json.GetProperty("homeProductsCount").GetInt32(), first.Json.GetProperty("isActive").GetBoolean(),
            first.Json.GetProperty("displayOrder").GetInt32(), second.Json.GetProperty("displayOrder").GetInt32()));

        var id = Id(second);
        var edited = (await _owner.PutAsync($"/categories/{id}", new CategoryBody("فساتين سهرة", "Evening dresses", "soiree"))).Ok();
        Assert.Equal("soiree", edited.Text("slug"));
        Assert.Equal("soiree", (await _owner.GetAsync($"/categories/{id}")).Ok().Text("slug"));
    }

    [Fact]
    public async Task A_typed_slug_that_is_taken_is_refused()
    {
        await CreateAsync("فساتين", "Dresses");
        var abayas = await CreateAsync("عبايات", "Abayas");

        (await _owner.PostAsync("/categories", new CategoryBody("فساتين", "Frocks", "dresses")))
            .Refused(HttpStatusCode.Conflict, "SLUG_TAKEN");
        (await _owner.PutAsync($"/categories/{abayas}", new CategoryBody("عبايات", "Abayas", "dresses")))
            .Refused(HttpStatusCode.Conflict, "SLUG_TAKEN");
    }

    [Fact]
    public async Task A_changed_slug_leaves_its_old_one_taken_for_others()
    {
        var dresses = await CreateAsync("فساتين", "Dresses");
        (await _owner.PutAsync($"/categories/{dresses}", new CategoryBody("فساتين", "Dresses", "all-dresses"))).Ok();

        // The old address still leads to this category, so another may not take it.
        (await _owner.PostAsync("/categories", new CategoryBody("فساتين", "Frocks", "dresses")))
            .Refused(HttpStatusCode.Conflict, "SLUG_TAKEN");
        // Taking it back is fine.
        (await _owner.PutAsync($"/categories/{dresses}", new CategoryBody("فساتين", "Dresses", "dresses"))).Ok();
    }

    [Fact]
    public async Task The_tree_comes_back_in_order_with_children_under_their_parent()
    {
        var dresses = await CreateAsync("فساتين", "Dresses");
        var abayas = await CreateAsync("عبايات", "Abayas");
        var evening = await CreateAsync("سهرة", "Evening", dresses);
        var daily = await CreateAsync("يومي", "Daily", dresses);

        var tree = await TreeAsync();

        Assert.Equal([dresses, abayas], tree.Select(Id));
        Assert.Equal([evening, daily], tree[0].GetProperty("children").EnumerateArray().Select(Id));
        Assert.Empty(tree[1].GetProperty("children").EnumerateArray());
    }

    [Fact]
    public async Task Each_category_in_the_tree_says_how_many_products_it_has()
    {
        var catalog = await CatalogSetup.StartAsync(_owner);
        var evening = await CreateAsync("سهرة", "Evening", catalog.CategoryId);
        await catalog.CreateAsync(catalog.Body("One"));
        await catalog.CreateAsync(catalog.Body("Two"));

        var tree = await TreeAsync();

        Assert.Equal(2, tree.Single(node => Id(node) == catalog.CategoryId).GetProperty("productCount").GetInt32());
        Assert.Equal(0, tree[0].GetProperty("children").EnumerateArray().Single(node => Id(node) == evening).GetProperty("productCount").GetInt32());
    }

    [Fact]
    public async Task A_third_level_is_refused()
    {
        var dresses = await CreateAsync("فساتين", "Dresses");
        var evening = await CreateAsync("سهرة", "Evening", dresses);

        (await _owner.PostAsync("/categories", new CategoryBody("طويل", "Long", ParentId: evening)))
            .Refused(HttpStatusCode.Conflict, "CATEGORY_DEPTH_EXCEEDED");

        var abayas = await CreateAsync("عبايات", "Abayas");
        (await _owner.PutAsync($"/categories/{dresses}", new CategoryBody("فساتين", "Dresses", ParentId: abayas)))
            .Refused(HttpStatusCode.Conflict, "CATEGORY_DEPTH_EXCEEDED");
    }

    [Fact]
    public async Task The_whole_tree_is_reordered_and_a_category_can_move_under_another_parent()
    {
        var dresses = await CreateAsync("فساتين", "Dresses");
        var abayas = await CreateAsync("عبايات", "Abayas");
        var evening = await CreateAsync("سهرة", "Evening", dresses);
        _storefront.Clear();

        (await _owner.PutAsync("/categories/order", new CategoryOrderItem[]
        {
            new(abayas, null, 1), new(dresses, null, 2), new(evening, abayas, 1),
        })).Ok();

        var tree = await TreeAsync();
        Assert.Equal([abayas, dresses], tree.Select(Id));
        Assert.Equal([evening], tree[0].GetProperty("children").EnumerateArray().Select(Id));
        Assert.Contains("catalog", _storefront.Tags);

        // Moving by its own form puts it last under the new parent.
        (await _owner.PutAsync($"/categories/{evening}", new CategoryBody("سهرة", "Evening", ParentId: dresses))).Ok();
        Assert.Equal(dresses, (await _owner.GetAsync($"/categories/{evening}")).Json.GetProperty("parentId").GetInt32());
    }

    public static TheoryData<string> WrongOrders() => ["missing", "extra", "repeated"];

    [Theory]
    [MemberData(nameof(WrongOrders))]
    public async Task An_order_that_does_not_name_every_category_once_saves_nothing(string wrong)
    {
        var dresses = await CreateAsync("فساتين", "Dresses");
        var abayas = await CreateAsync("عبايات", "Abayas");
        CategoryOrderItem[] order = wrong switch
        {
            "missing" => [new(abayas, null, 1)],
            "extra" => [new(abayas, null, 1), new(dresses, null, 2), new(999, null, 3)],
            _ => [new(abayas, null, 1), new(dresses, null, 2), new(abayas, null, 3)],
        };

        (await _owner.PutAsync("/categories/order", order)).Refused(HttpStatusCode.Conflict, "ORDER_OUT_OF_DATE");

        Assert.Equal([dresses, abayas], (await TreeAsync()).Select(Id));
    }

    [Fact]
    public async Task A_category_with_children_cannot_be_deleted_and_a_delete_only_marks_it()
    {
        var dresses = await CreateAsync("فساتين", "Dresses");
        var evening = await CreateAsync("سهرة", "Evening", dresses);

        (await _owner.DeleteAsync($"/categories/{dresses}")).Refused(HttpStatusCode.Conflict, "CATEGORY_HAS_PRODUCTS");

        (await _owner.DeleteAsync($"/categories/{evening}")).Ok();

        (await _owner.GetAsync($"/categories/{evening}")).Refused(HttpStatusCode.NotFound, "CATEGORY_NOT_FOUND");
        Assert.Empty((await TreeAsync())[0].GetProperty("children").EnumerateArray());
        Assert.True(await _api.WithDbAsync(db => db.Categories.IgnoreQueryFilters().Where(row => row.Id == evening).Select(row => row.IsDeleted).SingleAsync()));
        // Its slug is free again.
        (await _owner.PostAsync("/categories", new CategoryBody("سهرة", "Evening", "evening"))).Ok();
    }

    [Fact]
    public async Task Each_write_clears_the_catalogue_and_its_own_page_and_leaves_an_audit_entry()
    {
        var created = (await _api.AuditAsync(AuditActions.Created)).Count;
        var dresses = await CreateAsync("فساتين", "Dresses");
        Assert.Contains("catalog", _storefront.Tags);
        Assert.Equal(created + 1, (await _api.AuditAsync(AuditActions.Created)).Count);

        _storefront.Clear();
        var updated = (await _api.AuditAsync(AuditActions.Updated)).Count;
        var off = (await _owner.PutAsync($"/categories/{dresses}", new CategoryBody("فساتين", "Dresses", IsActive: false))).Ok();
        Assert.False(off.Json.GetProperty("isActive").GetBoolean());
        Assert.Equal(["catalog", $"category:{dresses}"], _storefront.Tags.Order());
        Assert.Equal(updated + 1, (await _api.AuditAsync(AuditActions.Updated)).Count);

        _storefront.Clear();
        (await _owner.DeleteAsync($"/categories/{dresses}")).Ok();
        Assert.Equal(["catalog", $"category:{dresses}"], _storefront.Tags.Order());
        Assert.Single(await _api.AuditAsync(AuditActions.Deleted));
    }

    [Fact]
    public async Task Orders_staff_can_look_but_not_change_and_a_manager_can_change()
    {
        var dresses = await CreateAsync("فساتين", "Dresses");
        await _api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        await _api.AddAdminAsync("manager@example.com", AdminRole.Manager);
        var staff = await _api.SignInAsync("staff@example.com");
        var manager = await _api.SignInAsync("manager@example.com");

        (await staff.GetAsync("/categories")).Ok();
        (await staff.GetAsync($"/categories/{dresses}")).Ok();
        (await staff.PostAsync("/categories", new CategoryBody("عبايات", "Abayas"))).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await staff.DeleteAsync($"/categories/{dresses}")).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await manager.PostAsync("/categories", new CategoryBody("عبايات", "Abayas"))).Ok();
    }

    [Fact]
    public async Task An_unknown_category_is_not_found_and_an_unknown_parent_is_refused()
    {
        (await _owner.GetAsync("/categories/999")).Refused(HttpStatusCode.NotFound, "CATEGORY_NOT_FOUND");
        (await _owner.PutAsync("/categories/999", new CategoryBody("فساتين", "Dresses"))).Refused(HttpStatusCode.NotFound, "CATEGORY_NOT_FOUND");
        (await _owner.DeleteAsync("/categories/999")).Refused(HttpStatusCode.NotFound, "CATEGORY_NOT_FOUND");

        var answer = await _owner.PostAsync("/categories", new CategoryBody("فساتين", "Dresses", ParentId: 999));
        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(answer.Json.GetProperty("errors").TryGetProperty("parentId", out _), answer.Body);
    }

    public static TheoryData<CategoryBody, string> Refusals() => new()
    {
        { new CategoryBody(new string('ع', 81), "Dresses"), "nameAr" },
        { new CategoryBody("فساتين", new string('a', 81)), "nameEn" },
        { new CategoryBody("فساتين", null), "nameEn" },
        { new CategoryBody("فساتين", "Dresses", "Not A Slug"), "slug" },
        { new CategoryBody("فساتين", "Dresses", new string('a', 201)), "slug" },
        { new CategoryBody("فساتين", "Dresses", DescriptionAr: new string('ع', 1001), DescriptionEn: "Text"), "descriptionAr" },
        { new CategoryBody("فساتين", "Dresses", DescriptionAr: "نص"), "descriptionEn" },
        { new CategoryBody("فساتين", "Dresses", SeoTitleAr: "عنوان", SeoTitleEn: new string('a', 71)), "seoTitleEn" },
        { new CategoryBody("فساتين", "Dresses", SeoDescriptionAr: new string('ع', 201), SeoDescriptionEn: "Text"), "seoDescriptionAr" },
        { new CategoryBody("فساتين", "Dresses", ImageUrl: "https://elsewhere.example/a.webp"), "imageUrl" },
        { new CategoryBody("فساتين", "Dresses", BannerImageUrl: "not an address"), "bannerImageUrl" },
        { new CategoryBody("فساتين", "Dresses", HomeProductsCount: 3), "homeProductsCount" },
        { new CategoryBody("فساتين", "Dresses", HomeProductsCount: 25), "homeProductsCount" },
    };

    [Theory]
    [MemberData(nameof(Refusals))]
    public async Task A_wrong_value_is_refused_and_names_its_field(CategoryBody body, string field)
    {
        var answer = await _owner.PostAsync("/categories", body);

        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(answer.Json.GetProperty("errors").TryGetProperty(field, out _), answer.Body);
    }

    private async Task<int> CreateAsync(string ar, string en, int? parentId = null) =>
        Id((await _owner.PostAsync("/categories", new CategoryBody(ar, en, ParentId: parentId))).Ok().Json);

    private async Task<List<JsonElement>> TreeAsync() =>
        [.. (await _owner.GetAsync("/categories")).Ok().Json.EnumerateArray()];

    private static int Id(Answer answer) => Id(answer.Json);

    private static int Id(JsonElement item) => item.GetProperty("id").GetInt32();
}
