using System.Data.Common;
using System.Text.Json;
using System.Text.Json.Serialization;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Storefront.Home;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Settings;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

public sealed class HomeCategoriesTests(Backing backing) : IAsyncLifetime
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };

    private readonly Reads _reads = new();
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        // Without the job, whose looks at the database would be counted too.
        _api = await AdminApi.StartAsync(backing, services: services =>
            services.WithoutOutboxJob().ConfigureDbContext<AppDbContext>(options => options.AddInterceptors(_reads)));
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
        (await _owner.PutAsync($"/categories/{_catalog.CategoryId}",
            new CategoryBody("فساتين", "Dresses", ShowOnHome: true, HomeProductsCount: 5))).Ok();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Rows_follow_the_tree_with_own_products_first_and_separate_limits()
    {
        var dresses = _catalog.CategoryId;
        var bags = await CategoryAsync("Bags");
        var evening = await CategoryAsync("Evening", dresses);
        var day = await CategoryAsync("Day", dresses);
        var bag = await PublishAsync(bags, "Bag");
        var last = await PublishAsync(evening, "Last");
        var first = await PublishAsync(day, "First");
        var second = await PublishAsync(day, "Second");
        var third = await PublishAsync(day, "Third");
        var fourth = await PublishAsync(day, "Fourth");
        await PublishAsync(day, "Fifth");
        var own = await PublishAsync(dresses, "Own");

        var before = await HomeAsync();
        Assert.Equal([dresses, bags], Tiles(before).Select(tile => tile.Id));
        Assert.Equal([own, last, first, second, third], Ids(Rows(before)[0]));
        (await _owner.PutAsync("/categories/order", new CategoryOrderItem[]
        {
            new(bags, null, 1), new(dresses, null, 2), new(day, dresses, 1), new(evening, dresses, 2),
        })).Ok();

        var after = await HomeAsync();
        Assert.Equal([bags, dresses], Tiles(after).Select(tile => tile.Id));
        Assert.Equal(7, Tiles(after)[1].Total);
        Assert.Equal("فساتين", Tiles(after)[1].Name);
        var rows = Rows(after);
        Assert.Equal([bags, dresses, day, evening], rows.Select(row => row.Category.Id));
        Assert.Equal([bag], Ids(rows[0]));
        Assert.Equal([own, first, second, third, fourth], Ids(rows[1]));
        Assert.Equal([first, second, third, fourth], Ids(rows[2]));
        Assert.Equal([last], Ids(rows[3]));
        Assert.Equal([1, 7, 5, 1], rows.Select(row => row.Total));
        Assert.Equal(ProductBadge.SoldOut, rows[1].Products[0].Badges[0]);
        Assert.Equal("Dresses", Rows(await HomeAsync("en"))[1].Category.Name);
    }

    [Fact]
    public async Task Only_visible_products_count_and_tiles_do_not_require_show_on_home()
    {
        var parent = _catalog.CategoryId;
        var hidden = await CategoryAsync("Hidden", parent);
        await PublishAsync(hidden, "Hidden dress");
        (await _owner.PutAsync($"/categories/{hidden}", new CategoryBody("مخفي", "Hidden", ParentId: parent, IsActive: false))).Ok();
        await _catalog.CreateWithPictureAsync(_catalog.Body("Draft"));
        var archived = await PublishAsync(parent, "Archived");
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();
        var deleted = await PublishAsync(parent, "Deleted");
        (await _owner.DeleteAsync($"/products/{deleted}")).Ok();
        await CategoryAsync("Empty");
        var empty = await HomeAsync();
        Assert.DoesNotContain(empty.Sections, section => section.Type is HomeSectionType.CategoryRows or HomeSectionType.CategoryTiles);

        var child = await CategoryAsync("Child", parent, show: false);
        var only = await PublishAsync(child, "Child dress");
        var bags = await CategoryAsync("Bags", show: false);
        await PublishAsync(bags, "Bag");
        var home = await HomeAsync();
        Assert.Equal([parent, bags], Tiles(home).Select(tile => tile.Id));
        Assert.All(Tiles(home), tile => Assert.Equal(1, tile.Total));
        Assert.Equal([only], Ids(Assert.Single(Rows(home))));
        (await _owner.PutAsync($"/categories/{parent}", new CategoryBody("فساتين", "Dresses", IsActive: false))).Ok();
        var remaining = await HomeAsync();
        Assert.Equal(bags, Assert.Single(Tiles(remaining)).Id);
        Assert.DoesNotContain(remaining.Sections, section => section.Type == HomeSectionType.CategoryRows);
    }

    [Fact]
    public async Task Reordering_changing_price_and_adjusting_stock_refresh_the_cached_cards()
    {
        var product = await _catalog.PublishedAsync();
        var id = Id(product);
        var next = await PublishAsync(_catalog.CategoryId, "Next");
        Assert.Equal([id, next], Ids(Assert.Single(Rows(await HomeAsync()))));
        (await _owner.PutAsync($"/categories/{_catalog.CategoryId}/products/order", new { ids = new[] { next, id } })).Ok();
        Assert.Equal([next, id], Ids(Assert.Single(Rows(await HomeAsync()))));
        var current = (await _owner.GetAsync($"/products/{id}")).Ok().Json;
        (await _owner.PutAsync($"/products/{id}", _catalog.Body() with { Price = 999, RowVersion = Version(current) })).Ok();
        var card = Rows(await HomeAsync())[0].Products[1];
        Assert.Equal(999m, card.Price);
        Assert.False(card.InStock);
        var variant = Id(product.GetProperty("variants")[0]);
        (await _owner.PostAsync($"/variants/{variant}/stock-adjust", new { change = 2, reason = "Restock", note = (string?)null })).Ok();
        var available = Rows(await HomeAsync())[0].Products[1];
        Assert.True(available.InStock);
        Assert.Equal([ProductBadge.LowStock], available.Badges);

        var governorates = (await _owner.GetAsync("/governorates")).Ok().Json.EnumerateArray();
        (await _owner.PutAsync("/settings/shipping", new ShippingBody(LowStockThreshold: 1)
        {
            Governorates = [.. governorates.Select(row => new GovernorateBody(Id(row)))],
        })).Ok();
        Assert.DoesNotContain(ProductBadge.LowStock, Rows(await HomeAsync())[0].Products[1].Badges);
    }

    [Fact]
    public async Task The_home_page_follows_the_saved_title_order_and_visibility_of_each_category_section()
    {
        await PublishAsync(_catalog.CategoryId, "Dress");
        Assert.Single(Tiles(await HomeAsync()));
        await SaveSectionsAsync(showTiles: true);
        var home = await HomeAsync();
        Assert.Equal([HomeSectionType.Newsletter, HomeSectionType.NewIn, HomeSectionType.CategoryTiles, HomeSectionType.Hero],
            home.Sections.Select(section => section.Type));
        Assert.Equal("اختاري القسم", Assert.Single(home.Sections, section => section.Type == HomeSectionType.CategoryTiles).Title);
        Assert.Single(Tiles(home));

        await SaveSectionsAsync(showTiles: false);
        home = await HomeAsync();
        Assert.DoesNotContain(home.Sections, section => section.Type == HomeSectionType.CategoryTiles);
        Assert.Single(Rows(home));
    }

    [Fact]
    public async Task More_categories_do_not_add_queries()
    {
        await PublishAsync(_catalog.CategoryId, "Dress");
        _reads.Commands.Clear();
        Assert.Single(Rows(await HomeAsync()));
        var one = _reads.Commands.Count;
        Assert.True(one > 0);
        foreach (var name in new[] { "Bags", "Shoes", "Abayas" })
        {
            await PublishAsync(await CategoryAsync(name), name);
        }

        _reads.Commands.Clear();
        Assert.Equal(4, Rows(await HomeAsync()).Count);
        Assert.Equal(one, _reads.Commands.Count);
        Assert.Contains(_reads.Commands, sql => sql.Contains("ROW_NUMBER", StringComparison.OrdinalIgnoreCase)
            && sql.Contains("CategoryId", StringComparison.Ordinal));
    }

    private async Task SaveSectionsAsync(bool showTiles)
    {
        var current = (await _owner.GetAsync("/home-sections")).Ok().Json.GetProperty("sections");
        var sections = current.EnumerateArray().Select(item =>
        {
            var section = item.Deserialize<HomeSectionBody>(Json)!;
            return item.GetProperty("type").GetString() switch
            {
                "CategoryTiles" => section with { IsVisible = showTiles, TitleAr = "اختاري القسم", TitleEn = "Choose a category" },
                "CategoryRows" => section with { IsVisible = !showTiles },
                _ => section,
            };
        }).Reverse().ToList();
        (await _owner.PutAsync("/home-sections", new HomeSectionsBody(sections))).Ok();
    }

    private async Task<int> CategoryAsync(string name, int? parent = null, bool show = true) =>
        Id((await _owner.PostAsync("/categories", new CategoryBody("قسم " + name, name, ParentId: parent,
            ShowOnHome: show, HomeProductsCount: 4))).Ok().Json);

    private async Task<int> PublishAsync(int category, string name) =>
        Id(await _catalog.PublishedAsync(_catalog.Body(name) with { CategoryId = category }));

    private async Task<HomeView> HomeAsync(string lang = "ar") =>
        (await _api.ReadPublicAsync($"/home?lang={lang}")).Deserialize<HomeView>(Json)!;

    private static IReadOnlyList<HomeCategoryRow> Rows(HomeView home) =>
        Assert.Single(home.Sections, section => section.Type == HomeSectionType.CategoryRows).Rows!;

    private static IReadOnlyList<HomeCategoryTile> Tiles(HomeView home) =>
        Assert.Single(home.Sections, section => section.Type == HomeSectionType.CategoryTiles).Tiles!;

    private static IEnumerable<int> Ids(HomeCategoryRow row) => row.Products.Select(product => product.Id);

    private sealed class Reads : DbCommandInterceptor
    {
        public List<string> Commands { get; } = [];

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            Commands.Add(command.CommandText);
            return ValueTask.FromResult(result);
        }
    }
}
