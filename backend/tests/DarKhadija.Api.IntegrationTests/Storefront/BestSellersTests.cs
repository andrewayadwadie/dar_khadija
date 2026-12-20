using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Home;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Settings;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

public sealed class BestSellersTests(Backing backing) : IAsyncLifetime
{
    private const string Path = "/products/best-sellers";
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };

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
    public async Task Home_uses_the_saved_count_and_order_across_categories_and_can_hide_the_section()
    {
        var bags = Id((await _owner.PostAsync("/categories", new CategoryBody("حقائب", "Bags"))).Ok().Json);
        var ids = new List<int>();
        for (var i = 1; i <= 10; i++)
        {
            ids.Add(await FlaggedAsync($"Item {i}", i % 2 == 0 ? bags : _catalog.CategoryId));
        }

        ids.Reverse();
        await OrderAsync(ids);
        var home = await HomeAsync();
        Assert.Equal(ids.Take(8), home.Select(card => card.Id));
        Assert.Equal(["حقائب", "فساتين"], home.Take(2).Select(card => card.CategoryName));
        Assert.All(home, card => Assert.Equal(ProductBadge.SoldOut, card.Badges[0]));
        await ConfigureAsync(4, true);
        Assert.Equal(ids.Take(4), (await HomeAsync()).Select(card => card.Id));
        await ConfigureAsync(4, false);
        Assert.Empty(await HomeAsync());
        Assert.Equal(ids, (await PageAsync()).Items.Select(card => card.Id));
    }

    [Fact]
    public async Task Only_visible_flagged_products_take_places_and_an_empty_section_is_omitted()
    {
        await _catalog.PublishedAsync();
        Assert.Empty(await HomeAsync());
        var draft = Id(await _catalog.CreateAsync(_catalog.Body("Draft")));
        await FlagAsync(draft, true);
        var archived = await FlaggedAsync("Archived");
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();
        var deleted = await FlaggedAsync("Deleted");
        (await _owner.DeleteAsync($"/products/{deleted}")).Ok();
        await FlaggedAsync("Hidden");
        var child = Id((await _owner.PostAsync("/categories",
            new CategoryBody("سهرة", "Evening", ParentId: _catalog.CategoryId))).Ok().Json);
        await FlaggedAsync("Child", child);
        (await _owner.PutAsync($"/categories/{_catalog.CategoryId}",
            new CategoryBody("فساتين", "Dresses", IsActive: false))).Ok();
        Assert.Empty(await HomeAsync());
        Assert.Equal(0, (await PageAsync()).Total);

        var bags = Id((await _owner.PostAsync("/categories", new CategoryBody("حقائب", "Bags"))).Ok().Json);
        var visible = await FlaggedAsync("Bag", bags);
        Assert.Equal(visible, Assert.Single(await HomeAsync()).Id);
        var page = await PageAsync("?pageSize=1");
        Assert.Equal(1, page.Total);
        Assert.Equal(visible, Assert.Single(page.Items).Id);
    }

    [Fact]
    public async Task Paging_keeps_both_languages_and_sizes_separate_and_reordering_and_unflagging_refresh_both_lists()
    {
        var first = await FlaggedAsync("First");
        var second = await FlaggedAsync("Second");
        var third = await FlaggedAsync("Third");
        Assert.Equal([first, second, third], (await HomeAsync()).Select(card => card.Id));
        var page = await PageAsync();
        Assert.Equal((1, 24, 3), (page.Page, page.PageSize, page.Total));
        Assert.Equal("فستان سهرة", page.Items[0].Name);
        Assert.Equal("First", (await PageAsync("?lang=en", "ar")).Items[0].Name);
        Assert.Equal("First", (await PageAsync("", "en")).Items[0].Name);
        Assert.Equal([first, second], (await PageAsync("?pageSize=2")).Items.Select(card => card.Id));
        var last = await PageAsync("?page=2&pageSize=2");
        Assert.Equal((2, 2, 3), (last.Page, last.PageSize, last.Total));
        Assert.Equal(third, Assert.Single(last.Items).Id);
        Assert.Empty((await PageAsync("?page=3&pageSize=2")).Items);

        await OrderAsync([third, second, first]);
        Assert.Equal([third, second, first], (await HomeAsync()).Select(card => card.Id));
        Assert.Equal(first, Assert.Single((await PageAsync("?page=2&pageSize=2")).Items).Id);
        Assert.Equal("Third", (await PageAsync("?lang=en")).Items[0].Name);
        await FlagAsync(third, false);
        Assert.Equal([second, first], (await HomeAsync()).Select(card => card.Id));
        Assert.Equal([second, first], (await PageAsync()).Items.Select(card => card.Id));
        Assert.Empty((await PageAsync("?page=2&pageSize=2")).Items);
    }

    [Fact]
    public async Task Page_size_is_bounded_and_invalid_pages_are_refused()
    {
        Assert.Equal(48, (await PageAsync("?pageSize=48")).PageSize);
        foreach (var query in new[] { "?pageSize=49", "?pageSize=0", "?page=0", "?page=2147483647" })
        {
            var failure = await _api.ReadPublicFailureAsync(Path + query);
            Assert.Equal(HttpStatusCode.BadRequest, failure.Status);
            Assert.Equal("VALIDATION_FAILED", failure.Code);
        }
    }

    private async Task<int> FlaggedAsync(string name, int? category = null)
    {
        var id = Id(await _catalog.PublishedAsync(_catalog.Body(name) with { CategoryId = category ?? _catalog.CategoryId }));
        await FlagAsync(id, true);
        return id;
    }

    private async Task FlagAsync(int id, bool isBestSeller) =>
        (await _owner.PatchAsync($"/products/{id}/best-seller", new { isBestSeller })).Ok();

    private async Task OrderAsync(IReadOnlyList<int> ids) =>
        (await _owner.PutAsync("/best-sellers/order", new { ids })).Ok();

    private async Task ConfigureAsync(int count, bool visible)
    {
        var current = (await _owner.GetAsync("/home-sections")).Ok().Json.GetProperty("sections");
        var sections = current.EnumerateArray().Select(item =>
        {
            var section = item.Deserialize<HomeSectionBody>(Json)!;
            return item.GetProperty("type").GetString() == "BestSellers"
                ? section with { IsVisible = visible, ItemCount = count }
                : section;
        }).ToList();
        (await _owner.PutAsync("/home-sections", new HomeSectionsBody(sections))).Ok();
    }

    private async Task<IReadOnlyList<ProductCardView>> HomeAsync()
    {
        var home = (await _api.ReadPublicAsync("/home")).Deserialize<HomeView>(Json)!;
        var section = home.Sections.SingleOrDefault(section => section.Type == HomeSectionType.BestSellers);
        if (section is null)
        {
            return [];
        }

        Assert.NotEmpty(section.Products!);
        return section.Products!;
    }

    private async Task<PagedList<ProductCardView>> PageAsync(string query = "", string? language = null) =>
        (await _api.ReadPublicAsync(Path + query, language)).Deserialize<PagedList<ProductCardView>>(Json)!;
}
