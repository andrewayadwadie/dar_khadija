using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

/// <summary>T029: the filters of GET /products (008 FR-006, FR-006a, FR-007).</summary>
public sealed class ProductFiltersTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private FilterShop _shop = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _shop = await FilterShop.StartAsync(_api);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Colour_and_size_need_one_choice_in_stock_that_is_both()
    {
        var both = await _shop.AddAsync("Both", null, new("jet", "S"), new("jet", "M"));
        var apart = await _shop.AddAsync("Apart", null, new("jet", "S"), new("ruby", "M"));
        var sold = await _shop.AddAsync("Sold", null, new("jet", "M", Stock: 0), new("jet", "L"));
        var off = await _shop.AddAsync("Off", null, new("jet", "M", IsActive: false), new("jet", "L"));

        Assert.Equal([both], await _shop.IdsAsync("colors=jet&sizes=M"));
        Assert.Equal([both, apart, sold, off], await _shop.IdsAsync("colors=jet"));
        Assert.Equal([both, apart], await _shop.IdsAsync("sizes=M"));
        Assert.Equal([both, apart], await _shop.IdsAsync("sizes=m")); // Codes are read as the dashboard reads them.
        Assert.Equal([both, apart], await _shop.IdsAsync("colors=jet&colors=ruby&sizes=M"));
        Assert.Equal([both, apart, sold, off], await _shop.IdsAsync("sizes=M&sizes=S&sizes=L"));
        Assert.Empty(await _shop.IdsAsync("colors=ruby&sizes=L"));
    }

    [Theory]
    [InlineData("types", "product-types")]
    [InlineData("ages", "age-groups")]
    [InlineData("materials", "materials")]
    [InlineData("occasions", "occasions")]
    [InlineData("seasons", "seasons")]
    [InlineData("fits", "fits")]
    public async Task Values_of_one_group_are_alternatives(string group, string kind)
    {
        var first = await _shop.LookupAsync(kind, "test-one");
        var second = await _shop.LookupAsync(kind, "test-two");
        ProductBody With(ProductBody body, int id) => kind switch
        {
            "product-types" => body with { ProductTypeId = id },
            "age-groups" => body with { AgeGroupId = id },
            "materials" => body with { MaterialId = id },
            "occasions" => body with { OccasionIds = [id] },
            "seasons" => body with { SeasonId = id },
            _ => body with { FitId = id },
        };
        var one = await _shop.AddAsync("One", body => With(body, first));
        var two = await _shop.AddAsync("Two", body => With(body, second));
        await _shop.AddAsync("Neither");

        Assert.Equal([one], await _shop.IdsAsync($"{group}=test-one"));
        Assert.Equal([one, two], await _shop.IdsAsync($"{group}=test-one&{group}=test-two"));
        Assert.Equal([one], await _shop.IdsAsync($"{group}=test-one&{group}=no-such-value"));
        Assert.Empty(await _shop.IdsAsync($"{group}=no-such-value"));

        await _shop.DeactivateAsync(kind, "test-two");
        Assert.Empty(await _shop.IdsAsync($"{group}=test-two"));
    }

    [Fact]
    public async Task Groups_combine_with_each_other_the_category_the_collection_and_the_text()
    {
        var evening = await _shop.CategoryAsync("Evening", _shop.Catalog.CategoryId);
        var bags = await _shop.CategoryAsync("Bags");
        var silk = await _shop.LookupAsync("materials", "raw-silk");
        var silkEvening = await _shop.AddAsync("Silk gown", body => body with { CategoryId = evening, MaterialId = silk }, new Choice("jet", null));
        var silkBag = await _shop.AddAsync("Silk bag", body => body with { CategoryId = bags, MaterialId = silk });
        var plain = await _shop.AddAsync("Plain gown", null, new Choice("jet", null));

        Assert.Equal([silkEvening], await _shop.IdsAsync("materials=raw-silk&colors=jet"));
        Assert.Equal([silkEvening], await _shop.IdsAsync("category=dresses&materials=raw-silk"));
        Assert.Equal([silkBag], await _shop.IdsAsync("q=silk&categories=bags"));
        Assert.Equal([silkEvening, plain], await _shop.IdsAsync("categories=dresses")); // With its children.
        Assert.Equal([silkEvening, silkBag], await _shop.IdsAsync("categories=evening&categories=bags"));
        Assert.Equal([silkEvening], await _shop.IdsAsync("category=dresses&categories=evening&categories=bags"));
        Assert.Equal([silkEvening, silkBag], await _shop.IdsAsync("collection=new&materials=raw-silk"));
        await _shop.BestSellerAsync(silkBag);
        Assert.Equal([silkBag], await _shop.IdsAsync("collection=best-sellers&materials=raw-silk"));
        Assert.Equal([silkBag], await _shop.IdsAsync("bestSeller=true"));
        Assert.Equal(3, (await _shop.IdsAsync("bestSeller=false")).Count);
    }

    [Fact]
    public async Task Price_limits_include_their_ends_and_keep_the_price_sorts()
    {
        var low = await _shop.AddAsync("Low", body => body with { Price = 100 });
        var mid = await _shop.AddAsync("Mid", body => body with { Price = 250.50m, CompareAtPrice = 900 });
        var high = await _shop.AddAsync("High", body => body with { Price = 400 });

        Assert.Equal([low, mid], await _shop.IdsAsync("maxPrice=250.5"));
        Assert.Equal([mid, high], await _shop.IdsAsync("minPrice=250.5"));
        Assert.Equal([mid], await _shop.IdsAsync("minPrice=101&maxPrice=399"));
        Assert.Equal([low], await _shop.IdsAsync("minPrice=100&maxPrice=100"));
        var rising = await _api.ReadPublicAsync("/products?minPrice=100&maxPrice=300&sort=price_asc");
        Assert.Equal([low, mid], rising.GetProperty("items").EnumerateArray().Select(Id));
        var falling = await _api.ReadPublicAsync("/products?minPrice=200&sort=price_desc");
        Assert.Equal([high, mid], falling.GetProperty("items").EnumerateArray().Select(Id));
    }

    [Fact]
    public async Task Rating_needs_three_ratings_and_new_ends_at_midnight_in_Cairo()
    {
        var good = await _shop.AddAsync("Good", body => body with { NewUntil = new DateOnly(2026, 12, 15) });
        var few = await _shop.AddAsync("Few");
        var poor = await _shop.AddAsync("Poor");
        await _shop.RateAsync(good, 4m, 3);
        await _shop.RateAsync(few, 5m, 2);
        await _shop.RateAsync(poor, 3.90m, 30);

        Assert.Equal([good], await _shop.IdsAsync("minRating=4"));
        Assert.Equal([good, poor], await _shop.IdsAsync("minRating=3.5"));

        Assert.Equal([good], await _shop.IdsAsync("isNew=true"));
        _api.Clock.UtcNow = new DateTime(2026, 12, 15, 22, 30, 0, DateTimeKind.Utc);
        Assert.Empty(await _shop.IdsAsync("isNew=true"));
    }

    [Theory]
    [InlineData("colors=Not_A_Slug")]
    [InlineData("types=")]
    [InlineData("sizes=%3Cb%3E")]
    [InlineData("minPrice=300&maxPrice=200")]
    [InlineData("minPrice=-1")]
    [InlineData("maxPrice=10.555")]
    [InlineData("minPrice=cheap")]
    [InlineData("minRating=6")]
    [InlineData("minRating=0")]
    public async Task A_malformed_filter_is_refused_by_the_list_and_the_facets(string query)
    {
        foreach (var path in new[] { "/products?", "/search/facets?" })
        {
            Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), await _api.ReadPublicFailureAsync(path + query));
        }
    }

    [Fact]
    public async Task At_most_twenty_values_fit_in_a_group()
    {
        static string Colors(int count) => string.Join('&', Enumerable.Range(1, count).Select(number => $"colors=c{number}"));

        Assert.Empty(await _shop.IdsAsync(Colors(20)));
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), await _api.ReadPublicFailureAsync("/products?" + Colors(21)));
    }
}
