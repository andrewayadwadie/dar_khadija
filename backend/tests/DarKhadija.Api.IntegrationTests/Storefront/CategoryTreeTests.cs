using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

public sealed class CategoryTreeTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Tree_localizes_in_dashboard_order_and_counts_only_visible_products()
    {
        var dresses = _catalog.CategoryId;
        var bags = await AddAsync("حقائب", "Bags");
        var evening = await AddAsync("سهرة", "Evening", dresses);
        var day = await AddAsync("يومي", "Day", dresses);
        var hidden = await AddAsync("مخفي", "Hidden", dresses);
        await _catalog.PublishedAsync(_catalog.Body("Own"));
        await _catalog.PublishedAsync(_catalog.Body("Evening dress") with { CategoryId = evening });
        await _catalog.PublishedAsync(_catalog.Body("Invisible dress") with { CategoryId = hidden });
        await _catalog.CreateAsync(_catalog.Body("Draft") with { CategoryId = evening });
        var archived = Id(await _catalog.PublishedAsync(_catalog.Body("Archived") with { CategoryId = evening }));
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();
        var deleted = Id(await _catalog.PublishedAsync(_catalog.Body("Deleted") with { CategoryId = evening }));
        (await _owner.DeleteAsync($"/products/{deleted}")).Ok();
        (await _owner.PutAsync($"/categories/{hidden}", new CategoryBody("مخفي", "Hidden", ParentId: dresses, IsActive: false))).Ok();

        var before = await ReadAsync();
        Assert.Equal([dresses, bags], before.Select(Id));
        (await _owner.PutAsync("/categories/order", new CategoryOrderItem[]
        {
            new(bags, null, 1), new(dresses, null, 2), new(day, dresses, 1),
            new(evening, dresses, 2), new(hidden, dresses, 3),
        })).Ok();

        var after = await ReadAsync();
        Assert.Equal([bags, dresses], after.Select(Id));
        Assert.Equal("حقائب", Name(after[0]));
        Assert.Equal(0, after[0].GetProperty("total").GetInt32());
        Assert.Equal(2, after[1].GetProperty("total").GetInt32());
        var children = after[1].GetProperty("children").EnumerateArray().ToList();
        Assert.Equal([day, evening], children.Select(Id));
        Assert.Equal([0, 1], children.Select(child => child.GetProperty("total").GetInt32()));
        Assert.Equal("سهرة", Name(children[1]));
        Assert.Equal("evening", children[1].GetProperty("slug").GetString());
        Assert.Equal("Bags", Name((await ReadAsync("?lang=en", "ar"))[0]));
        Assert.Equal("Bags", Name((await ReadAsync("", "en"))[0]));
    }

    [Fact]
    public async Task A_parent_change_refreshes_both_cached_languages_and_hides_its_children()
    {
        var dresses = _catalog.CategoryId;
        await AddAsync("سهرة", "Evening", dresses);
        Assert.Single(Assert.Single(await ReadAsync()).GetProperty("children").EnumerateArray());
        Assert.Equal("Dresses", Name(Assert.Single(await ReadAsync("?lang=en"))));
        (await _owner.PutAsync($"/categories/{dresses}", new CategoryBody("فساتين جديدة", "New dresses"))).Ok();
        Assert.Equal("فساتين جديدة", Name(Assert.Single(await ReadAsync())));
        Assert.Equal("New dresses", Name(Assert.Single(await ReadAsync("?lang=en"))));
        (await _owner.PutAsync($"/categories/{dresses}", new CategoryBody("فساتين", "Dresses", IsActive: false))).Ok();
        Assert.Empty(await ReadAsync());
        Assert.Empty(await ReadAsync("?lang=en"));
    }

    private async Task<int> AddAsync(string ar, string en, int? parent = null) =>
        Id((await _owner.PostAsync("/categories", new CategoryBody(ar, en, ParentId: parent))).Ok().Json);

    private async Task<List<JsonElement>> ReadAsync(string query = "", string? language = null) =>
        (await _api.ReadPublicAsync("/categories" + query, language)).EnumerateArray().ToList();

    private static string? Name(JsonElement node) => node.GetProperty("name").GetString();
}
