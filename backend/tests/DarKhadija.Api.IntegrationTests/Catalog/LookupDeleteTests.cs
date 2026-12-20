using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T046: lookups in use can't be deleted; she turns them off instead (US4: FR-003).</summary>
public sealed class LookupDeleteTests(Backing backing) : IAsyncLifetime
{
    private readonly StorefrontSpy _storefront = new();

    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: _storefront.Use);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    private async Task<int> InColorAsync(int colorId, string slug)
    {
        var product = await _catalog.CreateAsync(_catalog.Body(slug) with { Slug = slug });
        (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [colorId], [], [new(colorId, null, 2)]))).Ok();
        return Id(product);
    }

    private async Task<int> NewAsync(string kind, LookupBody body) => Id((await _owner.PostAsync($"/lookups/{kind}", body)).Ok().Json);

    [Fact]
    public async Task A_colour_on_two_products_is_refused_with_the_count_and_can_be_turned_off()
    {
        var mulberry = await NewAsync("colors", new LookupBody("توتي", "Mulberry", Hex: "#7B2D4F"));
        var first = await InColorAsync(mulberry, "first");
        await InColorAsync(mulberry, "second");
        _storefront.Clear();

        var refused = await _owner.DeleteAsync($"/lookups/colors/{mulberry}");

        refused.Refused(HttpStatusCode.Conflict, "LOOKUP_IN_USE");
        Assert.Equal(2, refused.Json.GetProperty("productCount").GetInt32());
        Assert.Empty(_storefront.Tags);

        (await _owner.PutAsync($"/lookups/colors/{mulberry}", new LookupBody("توتي", "Mulberry", IsActive: false, Hex: "#7B2D4F"))).Ok();
        var listed = (await _owner.GetAsync("/lookups/colors")).Ok().Json.EnumerateArray().Single(color => Id(color) == mulberry);
        Assert.False(listed.GetProperty("isActive").GetBoolean()); // The pickers offer only active ones.
        Assert.Equal(2, listed.GetProperty("productCount").GetInt32()); // The list says why it can't go.
        var variant = (await _owner.GetAsync($"/products/{first}")).Ok().Json.GetProperty("variants")[0];
        Assert.Equal(mulberry, variant.GetProperty("colorId").GetInt32());
    }

    [Fact]
    public async Task An_unused_item_is_deleted_and_the_catalogue_cleared()
    {
        var tag = await NewAsync("tags", new LookupBody("صيفي", "Summer"));
        _storefront.Clear();

        (await _owner.DeleteAsync($"/lookups/tags/{tag}")).Ok();

        Assert.DoesNotContain((await _owner.GetAsync("/lookups/tags")).Ok().Json.EnumerateArray(), item => Id(item) == tag);
        Assert.Equal(["catalog"], _storefront.Tags);
        (await _owner.DeleteAsync($"/lookups/tags/{tag}")).Refused(HttpStatusCode.NotFound, "LOOKUP_NOT_FOUND");
    }

    [Fact]
    public async Task Each_kind_counts_the_products_that_use_it()
    {
        var tag = await NewAsync("tags", new LookupBody("عيد", "Eid"));
        var occasion = await NewAsync("occasions", new LookupBody("خطوبة", "Engagement"));
        var material = await NewAsync("materials", new LookupBody("حرير", "Silk"));
        var size = await NewAsync("sizes", new LookupBody(Code: "XXS", Group: "Clothing"));
        var product = await _catalog.CreateAsync(_catalog.Body() with
        {
            Slug = "tagged", TagIds = [tag], OccasionIds = [occasion], MaterialId = material,
        });
        (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [], [size], [new(null, size, 1)]))).Ok();

        foreach (var (kind, id) in (IEnumerable<(string, int)>)[("tags", tag), ("occasions", occasion), ("materials", material), ("sizes", size)])
        {
            var refused = await _owner.DeleteAsync($"/lookups/{kind}/{id}");
            refused.Refused(HttpStatusCode.Conflict, "LOOKUP_IN_USE");
            Assert.Equal(1, refused.Json.GetProperty("productCount").GetInt32());
        }

        var type = (await _owner.GetAsync($"/products/{Id(product)}")).Ok().Json.GetProperty("productTypeId").GetInt32();
        (await _owner.DeleteAsync($"/lookups/product-types/{type}")).Refused(HttpStatusCode.Conflict, "LOOKUP_IN_USE");
    }

    [Fact]
    public async Task A_deleted_product_still_holds_what_it_used()
    {
        var tag = await NewAsync("tags", new LookupBody("قديم", "Old"));
        var product = await _catalog.CreateAsync(_catalog.Body() with { Slug = "gone", TagIds = [tag] });
        (await _owner.DeleteAsync($"/products/{Id(product)}")).Ok();

        var refused = await _owner.DeleteAsync($"/lookups/tags/{tag}");

        refused.Refused(HttpStatusCode.Conflict, "LOOKUP_IN_USE");
        Assert.Equal(1, refused.Json.GetProperty("productCount").GetInt32());
    }

    [Fact]
    public async Task Deleting_an_unused_product_type_takes_its_size_guide()
    {
        var type = await NewAsync("product-types", new LookupBody("حزام", "Belt"));
        var guide = Id((await _owner.PostAsync("/size-guides", SizeGuidesTests.Guide(productTypeId: type))).Ok().Json);

        (await _owner.DeleteAsync($"/lookups/product-types/{type}")).Ok();

        (await _owner.GetAsync($"/size-guides/{guide}")).Refused(HttpStatusCode.NotFound, "SIZE_GUIDE_NOT_FOUND");
    }

    [Fact]
    public async Task An_unknown_kind_is_not_found() =>
        (await _owner.DeleteAsync("/lookups/flavours/1")).Refused(HttpStatusCode.NotFound, "LOOKUP_KIND_NOT_FOUND");
}
