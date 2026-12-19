using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T046: size guides for a category or a product type (US4: FR-003).</summary>
public sealed class SizeGuidesTests(Backing backing) : IAsyncLifetime
{
    private readonly StorefrontSpy _storefront = new();

    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _dresses = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: _storefront.Use);
        _owner = await _api.SignInAsOwnerAsync();
        _dresses = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    internal static object Guide(
        int? categoryId = null, int? productTypeId = null, string titleEn = "Dress sizes",
        object[]? columns = null, string?[][]? rows = null) => new
        {
            categoryId,
            productTypeId,
            titleAr = "مقاسات الفساتين",
            titleEn,
            columns = columns ?? [new { headerAr = "المقاس", headerEn = "Size" }, new { headerAr = "الصدر", headerEn = "Bust" }],
            rows = rows ?? [["S", "86"], ["M", "90"]],
            notesAr = "قيسي تحت الذراع",
            notesEn = "Measure under the arms",
        };

    private async Task<JsonElement> CreateAsync(object body) => (await _owner.PostAsync("/size-guides", body)).Ok().Json;

    private async Task<int> TypeAsync(string nameEn) =>
        Id((await _owner.PostAsync("/lookups/product-types", new LookupBody(nameEn, nameEn))).Ok().Json);

    [Fact]
    public async Task A_guide_is_added_read_changed_and_deleted()
    {
        _storefront.Clear();
        var created = await CreateAsync(Guide(_dresses.CategoryId));
        Assert.Equal(["catalog"], _storefront.Tags);

        var read = (await _owner.GetAsync($"/size-guides/{Id(created)}")).Ok().Json;
        Assert.Equal(_dresses.CategoryId, read.GetProperty("categoryId").GetInt32());
        Assert.Equal("Bust", read.GetProperty("columns")[1].GetProperty("headerEn").GetString());
        Assert.Equal("90", read.GetProperty("rows")[1][1].GetString());
        Assert.Equal("Measure under the arms", read.GetProperty("notesEn").GetString());
        Assert.Contains((await _owner.GetAsync("/size-guides")).Ok().Json.EnumerateArray(), guide => Id(guide) == Id(created));

        var type = await TypeAsync("Kaftan");
        var changed = (await _owner.PutAsync($"/size-guides/{Id(created)}", Guide(productTypeId: type, rows: [["L", "96"]]))).Ok().Json;
        Assert.Equal(JsonValueKind.Null, changed.GetProperty("categoryId").ValueKind);
        Assert.Equal(type, changed.GetProperty("productTypeId").GetInt32());
        Assert.Equal(1, changed.GetProperty("rows").GetArrayLength());

        (await _owner.DeleteAsync($"/size-guides/{Id(created)}")).Ok();
        (await _owner.GetAsync($"/size-guides/{Id(created)}")).Refused(HttpStatusCode.NotFound, "SIZE_GUIDE_NOT_FOUND");
    }

    [Fact]
    public async Task A_product_finds_its_category_then_the_parent_then_its_type()
    {
        var evening = Id((await _owner.PostAsync("/categories", new CategoryBody("سهرة", "Evening", ParentId: _dresses.CategoryId))).Ok().Json);
        var type = await TypeAsync("Gown");
        var byType = Id(await CreateAsync(Guide(productTypeId: type, titleEn: "Gown sizes")));

        Assert.Equal(byType, Id((await _owner.GetAsync($"/size-guides/find?categoryId={evening}&productTypeId={type}")).Ok().Json));

        var byParent = Id(await CreateAsync(Guide(_dresses.CategoryId)));
        Assert.Equal(byParent, Id((await _owner.GetAsync($"/size-guides/find?categoryId={evening}&productTypeId={type}")).Ok().Json));

        var byCategory = Id(await CreateAsync(Guide(evening, titleEn: "Evening sizes")));
        Assert.Equal(byCategory, Id((await _owner.GetAsync($"/size-guides/find?categoryId={evening}&productTypeId={type}")).Ok().Json));

        (await _owner.GetAsync($"/size-guides/find?productTypeId={await TypeAsync("Belt")}"))
            .Refused(HttpStatusCode.NotFound, "SIZE_GUIDE_NOT_FOUND");
    }

    [Fact]
    public async Task A_category_has_one_guide_at_most()
    {
        await CreateAsync(Guide(_dresses.CategoryId));

        (await _owner.PostAsync("/size-guides", Guide(_dresses.CategoryId))).Refused(HttpStatusCode.Conflict, "SIZE_GUIDE_TAKEN");
    }

    [Fact]
    public async Task Deleting_a_category_takes_its_guide()
    {
        var bags = await CatalogSetup.StartAsync(_owner, "Bags");
        var guide = Id(await CreateAsync(Guide(bags.CategoryId)));

        (await _owner.DeleteAsync($"/categories/{bags.CategoryId}")).Ok();

        (await _owner.GetAsync($"/size-guides/{guide}")).Refused(HttpStatusCode.NotFound, "SIZE_GUIDE_NOT_FOUND");
    }

    [Theory]
    [InlineData("title", "titleEn")]
    [InlineData("columns", "columns")]
    [InlineData("header", "columns")]
    [InlineData("rows", "rows")]
    [InlineData("cells", "rows")]
    [InlineData("both", "categoryId")]
    [InlineData("neither", "categoryId")]
    [InlineData("no category", "categoryId")]
    public async Task A_guide_over_the_limits_is_refused_and_names_the_field(string wrong, string field)
    {
        var type = await TypeAsync("Cape");
        var body = wrong switch
        {
            "title" => Guide(_dresses.CategoryId, titleEn: new string('a', 121)),
            "columns" => Guide(_dresses.CategoryId, columns: [.. Enumerable.Repeat(new { headerAr = "ع", headerEn = "C" }, 13)]),
            "header" => Guide(_dresses.CategoryId, columns: [new { headerAr = "المقاس", headerEn = "" }]),
            "rows" => Guide(_dresses.CategoryId, rows: []),
            "cells" => Guide(_dresses.CategoryId, rows: [["S"]]),
            "both" => Guide(_dresses.CategoryId, type),
            "neither" => Guide(),
            _ => Guide(999_999),
        };

        var refused = await _owner.PostAsync("/size-guides", body);

        refused.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal([field], refused.Json.GetProperty("errors").EnumerateObject().Select(property => property.Name));
    }
}
