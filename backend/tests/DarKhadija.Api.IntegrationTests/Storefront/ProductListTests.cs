using System.Data.Common;
using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

/// <summary>GET /products: the category, new-arrivals and best-sellers listings (006 FR-001, FR-008).</summary>
public sealed class ProductListTests(Backing backing) : IAsyncLifetime
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };

    private readonly StorefrontSpy _storefront = new();
    private readonly Reads _reads = new();
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: services =>
        {
            _storefront.Use(services);
            services.WithoutOutboxJob(); // Its looks at the database would be counted too.
            services.ConfigureDbContext<AppDbContext>(options => options.AddInterceptors(_reads));
        });
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_category_lists_its_own_products_then_each_child_in_order_with_sold_out_last()
    {
        var dresses = _catalog.CategoryId;
        var evening = await CategoryAsync("سهرة", "Evening", dresses);
        var day = await CategoryAsync("يومي", "Day", dresses);
        var hidden = await CategoryAsync("مخفي", "Hidden", dresses);
        var own1 = await InStockAsync("Own one", dresses);
        var ownSold = await SoldOutAsync("Own sold", dresses);
        var own2 = await InStockAsync("Own two", dresses);
        var evening1 = await InStockAsync("Evening one", evening);
        var daySold = await SoldOutAsync("Day sold", day);
        var day1 = await InStockAsync("Day one", day);
        await InStockAsync("Hidden one", hidden);
        await _catalog.CreateAsync(_catalog.Body("Draft"));
        var archived = await InStockAsync("Archived", dresses);
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();
        var deleted = await InStockAsync("Deleted", dresses);
        (await _owner.DeleteAsync($"/products/{deleted}")).Ok();
        (await _owner.PutAsync($"/categories/{hidden}", new CategoryBody("مخفي", "Hidden", ParentId: dresses, IsActive: false))).Ok();
        (await _owner.PutAsync("/categories/order", new CategoryOrderItem[]
        {
            new(dresses, null, 1), new(day, dresses, 1), new(evening, dresses, 2), new(hidden, dresses, 3),
        })).Ok();
        await OrderAsync(dresses, own2, ownSold, own1);
        await OrderAsync(day, daySold, day1);

        var page = await PageAsync("?category=dresses");
        Assert.Equal([own2, own1, day1, evening1, ownSold, daySold], page.Items.Select(card => card.Id));
        Assert.Equal((1, 24, 6), (page.Page, page.PageSize, page.Total));
        Assert.Equal([false, false], page.Items.TakeLast(2).Select(card => card.InStock));
        Assert.Equal([day1, daySold], (await PageAsync("?category=day")).Items.Select(card => card.Id));
        Assert.Equal([evening1], (await PageAsync("?category=evening")).Items.Select(card => card.Id));
        Assert.Equal("Own two", (await PageAsync("?category=dresses&lang=en")).Items[0].Name);
        await AssertNotFoundAsync("?category=hidden");
        await AssertNotFoundAsync("?category=nothing-here");

        var json = (await _api.ReadPublicAsync("/products?category=dresses")).GetRawText();
        Assert.DoesNotContain("cost", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("stockQuantity", json, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Pages_are_bounded_and_a_page_past_the_end_keeps_the_total()
    {
        var ids = new List<int>();
        for (var i = 1; i <= 3; i++)
        {
            ids.Add(await InStockAsync($"Dress {i}", _catalog.CategoryId));
        }

        var first = await PageAsync("?category=dresses&pageSize=2");
        Assert.Equal((1, 2, 3), (first.Page, first.PageSize, first.Total));
        Assert.Equal(ids.Take(2), first.Items.Select(card => card.Id));
        Assert.Equal(ids[2], Assert.Single((await PageAsync("?category=dresses&page=2&pageSize=2")).Items).Id);
        var past = await PageAsync("?category=dresses&page=3&pageSize=2");
        Assert.Empty(past.Items);
        Assert.Equal(3, past.Total);
        Assert.Equal(48, (await PageAsync("?category=dresses&pageSize=48")).PageSize);

        foreach (var query in new[]
        {
            "?category=dresses&pageSize=49", "?category=dresses&pageSize=0", "?category=dresses&page=0",
            "?category=dresses&page=2147483647", "?category=dresses&collection=new", "?collection=old",
            "?category=dresses&sort=cheapest", "?category=Not_A_Slug",
        })
        {
            var failure = await _api.ReadPublicFailureAsync("/products" + query);
            Assert.Equal(HttpStatusCode.BadRequest, failure.Status);
            Assert.Equal("VALIDATION_FAILED", failure.Code);
        }
    }

    [Fact]
    public async Task New_lists_every_visible_product_newest_first_and_best_sellers_follow_their_own_order()
    {
        var bags = await CategoryAsync("حقائب", "Bags");
        var older = await InStockAsync("Older", _catalog.CategoryId);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var bag = await InStockAsync("Bag", bags);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var newest = await InStockAsync("Newest", _catalog.CategoryId);
        await _catalog.CreateAsync(_catalog.Body("Draft"));
        Assert.Equal([newest, bag, older], (await PageAsync("?collection=new")).Items.Select(card => card.Id));

        foreach (var id in new[] { older, bag, newest })
        {
            (await _owner.PatchAsync($"/products/{id}/best-seller", new { isBestSeller = true })).Ok();
        }

        Assert.Equal([older, bag, newest], (await PageAsync("?collection=best-sellers")).Items.Select(card => card.Id));
        _storefront.Clear();
        (await _owner.PutAsync("/best-sellers/order", new { ids = new[] { bag, newest, older } })).Ok();
        Assert.Contains("best-sellers", _storefront.Tags);
        Assert.Equal([bag, newest, older], (await PageAsync("?collection=best-sellers")).Items.Select(card => card.Id));
        await SetStockAsync(bag, 0);
        Assert.Equal([newest, older, bag], (await PageAsync("?collection=best-sellers")).Items.Select(card => card.Id));
    }

    [Fact]
    public async Task Reordering_a_price_change_and_a_stock_change_show_in_the_next_answer()
    {
        var first = await InStockAsync("First", _catalog.CategoryId);
        var second = await InStockAsync("Second", _catalog.CategoryId);
        Assert.Equal([first, second], (await PageAsync("?category=dresses")).Items.Select(card => card.Id));

        _storefront.Clear();
        await OrderAsync(_catalog.CategoryId, second, first);
        Assert.Contains($"category:{_catalog.CategoryId}", _storefront.Tags);
        Assert.Equal([second, first], (await PageAsync("?category=dresses")).Items.Select(card => card.Id));

        var current = (await _owner.GetAsync($"/products/{second}")).Ok().Json;
        (await _owner.PutAsync($"/products/{second}",
            _catalog.Body("Second") with { Price = 999, RowVersion = Version(current) })).Ok();
        Assert.Equal(999m, (await PageAsync("?category=dresses")).Items[0].Price);

        await SetStockAsync(second, 0);
        var page = await PageAsync("?category=dresses");
        Assert.Equal([first, second], page.Items.Select(card => card.Id));
        Assert.False(page.Items[1].InStock);
    }

    [Fact]
    public async Task A_larger_page_does_not_add_queries()
    {
        for (var i = 1; i <= 4; i++)
        {
            await InStockAsync($"Dress {i}", _catalog.CategoryId);
        }

        Assert.Equal(4, (await PageAsync("?category=dresses&pageSize=3")).Total);
        _reads.Commands.Clear();
        Assert.Single((await PageAsync("?category=dresses&pageSize=1")).Items);
        var one = _reads.Commands.Count;
        Assert.True(one > 0);
        _reads.Commands.Clear();
        Assert.Equal(4, (await PageAsync("?category=dresses&pageSize=4")).Items.Count);
        Assert.Equal(one, _reads.Commands.Count);
    }

    private async Task<int> CategoryAsync(string ar, string en, int? parent = null) =>
        Id((await _owner.PostAsync("/categories", new CategoryBody(ar, en, ParentId: parent))).Ok().Json);

    /// <summary>Published with one choice in stock, and a cost price that must never leave the dashboard.</summary>
    private async Task<int> InStockAsync(string name, int category, int stock = 8)
    {
        var product = await _catalog.PublishedAsync(_catalog.Body(name) with { CategoryId = category, CostPrice = 432 });
        (await _owner.PutAsync($"/products/{Id(product)}/variants",
            new VariantsBody(Version(product), [], [], [new(null, null, stock)]))).Ok();
        return Id(product);
    }

    private async Task<int> SoldOutAsync(string name, int category) =>
        Id(await _catalog.PublishedAsync(_catalog.Body(name) with { CategoryId = category }));

    private async Task SetStockAsync(int product, int stock)
    {
        var variant = (await _owner.GetAsync($"/products/{product}")).Ok().Json.GetProperty("variants")[0];
        var change = stock - variant.GetProperty("stockQuantity").GetInt32();
        (await _owner.PostAsync($"/variants/{Id(variant)}/stock-adjust", new { change, reason = "Damage", note = (string?)null })).Ok();
    }

    /// <summary>Puts these first, in this order, and keeps the rest of the category's list after them.</summary>
    private async Task OrderAsync(int category, params int[] first)
    {
        var current = (await _owner.GetAsync($"/categories/{category}/products/order")).Ok().Json.EnumerateArray().Select(Id);
        (await _owner.PutAsync($"/categories/{category}/products/order", new { ids = first.Concat(current.Except(first)).ToArray() })).Ok();
    }

    private async Task AssertNotFoundAsync(string query)
    {
        var failure = await _api.ReadPublicFailureAsync("/products" + query);
        Assert.Equal(HttpStatusCode.NotFound, failure.Status);
        Assert.Equal("CATEGORY_NOT_FOUND", failure.Code);
    }

    private async Task<PagedList<ProductCardView>> PageAsync(string query) =>
        (await _api.ReadPublicAsync("/products" + query)).Deserialize<PagedList<ProductCardView>>(Json)!;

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
