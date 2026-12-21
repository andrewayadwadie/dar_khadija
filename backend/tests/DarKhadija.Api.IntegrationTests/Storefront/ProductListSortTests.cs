using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Products;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

/// <summary>GET /products: the six sorts and the three quick chips (006 US5, FR-010, Clarifications Q3).</summary>
public sealed class ProductListSortTests(Backing backing) : IAsyncLifetime
{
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
    public async Task Price_and_newest_sorts_keep_sold_out_products_last_and_break_ties_by_id()
    {
        var mid = await ProductAsync("Mid", 300);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var cheapSold = await ProductAsync("Cheap sold", 50, stock: 0);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var cheap = await ProductAsync("Cheap", 100);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var dearSold = await ProductAsync("Dear sold", 900, stock: 0);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var dear = await ProductAsync("Dear", 500);
        var midTwin = await ProductAsync("Mid twin", 300);

        Assert.Equal([cheap, mid, midTwin, dear, cheapSold, dearSold], await IdsAsync("?category=dresses&sort=price_asc"));
        Assert.Equal([dear, mid, midTwin, cheap, dearSold, cheapSold], await IdsAsync("?category=dresses&sort=price_desc"));
        Assert.Equal([midTwin, dear, cheap, mid, dearSold, cheapSold], await IdsAsync("?category=dresses&sort=newest"));
        Assert.Equal([mid, cheap, dear, midTwin, cheapSold, dearSold], await IdsAsync("?category=dresses"));
        Assert.Equal([mid, cheap, dear, midTwin, cheapSold, dearSold], await IdsAsync("?category=dresses&sort=recommended"));

        // The same sorts on the other listings.
        Assert.Equal([cheap, mid, midTwin, dear, cheapSold, dearSold], await IdsAsync("?collection=new&sort=price_asc"));
        Assert.Equal([midTwin, dear, cheap, mid, dearSold, cheapSold], await IdsAsync("?collection=new"));
    }

    [Fact]
    public async Task Best_selling_puts_best_sellers_first_in_their_order_then_the_rest_in_dashboard_order()
    {
        var first = await ProductAsync("First", 100);
        var second = await ProductAsync("Second", 100);
        var third = await ProductAsync("Third", 100);
        var fourth = await ProductAsync("Fourth", 100);
        var soldStar = await ProductAsync("Sold star", 100, stock: 0);
        foreach (var id in new[] { fourth, soldStar, second })
        {
            (await _owner.PatchAsync($"/products/{id}/best-seller", new { isBestSeller = true })).Ok();
        }

        (await _owner.PutAsync("/best-sellers/order", new { ids = new[] { soldStar, second, fourth } })).Ok();

        Assert.Equal([second, fourth, first, third, soldStar], await IdsAsync("?category=dresses&sort=best_selling"));
        Assert.Equal([second, fourth, soldStar], await IdsAsync("?collection=best-sellers&sort=best_selling"));
    }

    [Fact]
    public async Task Top_rated_needs_three_ratings_then_falls_back_to_the_recommended_order()
    {
        var plain = await ProductAsync("Plain", 100);
        var good = await ProductAsync("Good", 100);
        var twoFives = await ProductAsync("Two fives", 100);
        var best = await ProductAsync("Best", 100);
        var bestMore = await ProductAsync("Best more", 100);
        var soldBest = await ProductAsync("Sold best", 100, stock: 0);
        await RateAsync(good, 4.10m, 7);
        await RateAsync(twoFives, 5m, 2);
        await RateAsync(best, 4.80m, 3);
        await RateAsync(bestMore, 4.80m, 12);
        await RateAsync(soldBest, 5m, 40);

        Assert.Equal([bestMore, best, good, plain, twoFives, soldBest], await IdsAsync("?category=dresses&sort=top_rated"));
    }

    [Fact]
    public async Task Chips_combine_with_and_change_the_total_and_keep_the_sort()
    {
        var today = new DateOnly(2026, 12, 15);
        var plain = await ProductAsync("Plain", 400);
        var sale = await ProductAsync("Sale", 300, change: body => body with { CompareAtPrice = 450 });
        var saleSold = await ProductAsync("Sale sold", 200, stock: 0, change: body => body with { CompareAtPrice = 260 });
        var fresh = await ProductAsync("Fresh", 600, change: body => body with { NewUntil = today });
        var stale = await ProductAsync("Stale", 700, change: body => body with { NewUntil = today.AddDays(-1) });
        var freshSale = await ProductAsync("Fresh sale", 100, change: body => body with { CompareAtPrice = 150, NewUntil = today.AddDays(9) });

        var all = await PageAsync("?category=dresses");
        Assert.Equal(6, all.Total);

        var inStock = await PageAsync("?category=dresses&inStock=true");
        Assert.Equal(5, inStock.Total);
        Assert.DoesNotContain(saleSold, inStock.Items.Select(card => card.Id));

        Assert.Equal([freshSale, sale, saleSold], await IdsAsync("?category=dresses&onSale=true&sort=price_asc"));
        Assert.Equal([freshSale, fresh], await IdsAsync("?category=dresses&isNew=true&sort=price_asc"));
        var both = await PageAsync("?category=dresses&onSale=true&isNew=true&inStock=true");
        Assert.Equal(1, both.Total);
        Assert.Equal(freshSale, Assert.Single(both.Items).Id);
        Assert.Equal([sale, freshSale], await IdsAsync("?category=dresses&onSale=true&inStock=true&sort=price_desc"));

        // A chip that is off filters nothing.
        Assert.Equal(6, (await PageAsync("?category=dresses&onSale=false&inStock=false&isNew=false")).Total);

        // New ends at Cairo midnight: 22:00 UTC on 15 December is already the 16th in Cairo.
        _api.Clock.UtcNow = new DateTime(2026, 12, 15, 22, 30, 0, DateTimeKind.Utc);
        Assert.Equal([freshSale], await IdsAsync("?category=dresses&isNew=true"));

        // The chips also apply to /new and /best-sellers.
        Assert.Equal([freshSale, sale, saleSold], await IdsAsync("?collection=new&onSale=true&sort=price_asc"));
        Assert.DoesNotContain(plain, await IdsAsync("?collection=new&onSale=true"));
        Assert.DoesNotContain(stale, await IdsAsync("?collection=new&isNew=true"));
    }

    [Fact]
    public async Task An_unknown_sort_is_refused()
    {
        foreach (var sort in new[] { "PRICE_ASC", "price-asc", "rating", "" })
        {
            var failure = await _api.ReadPublicFailureAsync($"/products?category=dresses&sort={sort}");
            Assert.Equal(HttpStatusCode.BadRequest, failure.Status);
            Assert.Equal("VALIDATION_FAILED", failure.Code);
        }
    }

    /// <summary>Published in the test category with one choice, so it is sold out when stock is 0.</summary>
    private async Task<int> ProductAsync(string name, decimal price, int stock = 8, Func<ProductBody, ProductBody>? change = null)
    {
        var body = _catalog.Body(name) with { Price = price };
        var product = await _catalog.PublishedAsync(change is null ? body : change(body));
        if (stock > 0)
        {
            (await _owner.PutAsync($"/products/{Id(product)}/variants",
                new VariantsBody(Version(product), [], [], [new(null, null, stock)]))).Ok();
        }

        return Id(product);
    }

    /// <summary>Reviews arrive in a later feature, so the totals are written straight to the table.</summary>
    private Task<int> RateAsync(int product, decimal average, int count) => _api.WithDbAsync(db => db.Products
        .Where(row => row.Id == product)
        .ExecuteUpdateAsync(set => set.SetProperty(row => row.RatingAverage, average).SetProperty(row => row.RatingCount, count)));

    private async Task<List<int>> IdsAsync(string query) => [.. (await PageAsync(query)).Items.Select(card => card.Id)];

    private async Task<PagedList<ProductCardView>> PageAsync(string query) =>
        (await _api.ReadPublicAsync("/products" + query)).Deserialize<PagedList<ProductCardView>>(Json)!;
}
