using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;

namespace DarKhadija.Api.IntegrationTests.Search;

/// <summary>T030: GET /search/facets, the counts beside each filter (008 FR-006, FR-006a).</summary>
public sealed class FacetsTests(Backing backing) : IAsyncLifetime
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
    public async Task A_group_ignores_its_own_choices_and_respects_the_others()
    {
        var silk = await _shop.LookupAsync("materials", "raw-silk");
        var wool = await _shop.LookupAsync("materials", "warm-wool");
        await _shop.AddAsync("Silk black", body => body with { MaterialId = silk }, new Choice("jet", null));
        await _shop.AddAsync("Silk red", body => body with { MaterialId = silk }, new Choice("ruby", null));
        await _shop.AddAsync("Wool black", body => body with { MaterialId = wool }, new Choice("jet", null));

        var all = await _shop.FacetsAsync("");
        Assert.Equal(3, all.GetProperty("total").GetInt32());
        Assert.Equal(["raw-silk 2", "warm-wool 1"], Counts(all, "materials"));
        Assert.Equal(["jet 2", "ruby 1"], Counts(all, "colors"));

        var chosen = await _shop.FacetsAsync("materials=raw-silk&colors=jet");
        Assert.Equal(1, chosen.GetProperty("total").GetInt32());
        Assert.Equal(["raw-silk 1", "warm-wool 1"], Counts(chosen, "materials"));
        Assert.Equal(["jet 1", "ruby 1"], Counts(chosen, "colors"));
    }

    [Fact]
    public async Task Colour_and_size_counts_look_at_the_same_choice()
    {
        await _shop.AddAsync("Both", null, new("jet", "M"), new("ruby", "S"));
        await _shop.AddAsync("Apart", null, new("jet", "S"), new("ruby", "M"));
        await _shop.AddAsync("Sold", null, new("jet", "M", Stock: 0), new("jet", "L"));

        Assert.Equal(["jet 3", "ruby 2"], Counts(await _shop.FacetsAsync(""), "colors"));
        Assert.Equal(["jet 1", "ruby 1"], Counts(await _shop.FacetsAsync("sizes=M"), "colors"));
        Assert.Equal(["S 1", "M 1", "L 1"], Counts(await _shop.FacetsAsync("colors=jet"), "sizes", "code"));
        Assert.Equal(["S 1", "M 1", "L 1"], Counts(await _shop.FacetsAsync("colors=jet&sizes=M"), "sizes", "code"));
    }

    [Fact]
    public async Task Options_without_products_are_left_out_unless_chosen_and_inactive_ones_always()
    {
        await _shop.LookupAsync("materials", "unused");
        var silk = await _shop.LookupAsync("materials", "raw-silk");
        var old = await _shop.LookupAsync("materials", "old-lace");
        await _shop.AddAsync("Silk", body => body with { MaterialId = silk });
        await _shop.AddAsync("Lace", body => body with { MaterialId = old });
        await _shop.DeactivateAsync("materials", "old-lace");

        Assert.Equal(["raw-silk 1"], Counts(await _shop.FacetsAsync(""), "materials"));
        Assert.Equal(["unused 0", "raw-silk 1"], Counts(await _shop.FacetsAsync("materials=unused"), "materials"));
        Assert.Equal(["raw-silk 1"], Counts(await _shop.FacetsAsync("materials=old-lace&materials=no-such"), "materials"));
        var english = await _shop.FacetsAsync("lang=en");
        Assert.Equal("Name raw-silk", english.GetProperty("materials")[0].GetProperty("name").GetString());
    }

    [Fact]
    public async Task Price_bounds_are_whole_pounds_and_ignore_the_price_filter()
    {
        await _shop.AddAsync("Low", body => body with { Price = 99.50m });
        await _shop.AddAsync("High", body => body with { Price = 400.10m, CompareAtPrice = 500 });

        foreach (var query in new[] { "", "minPrice=100&maxPrice=200" })
        {
            var price = (await _shop.FacetsAsync(query)).GetProperty("price");
            Assert.Equal((99m, 401m), (price.GetProperty("min").GetDecimal(), price.GetProperty("max").GetDecimal()));
        }

        var sale = (await _shop.FacetsAsync("onSale=true")).GetProperty("price");
        Assert.Equal(400m, sale.GetProperty("min").GetDecimal());
        Assert.Equal(JsonValueKind.Null, (await _shop.FacetsAsync("q=zzzzzz")).GetProperty("price").ValueKind);
    }

    [Fact]
    public async Task Yes_or_no_filters_count_what_they_would_leave()
    {
        var star = await _shop.AddAsync("Star", body => body with { CompareAtPrice = 2000, NewUntil = new DateOnly(2027, 1, 1) });
        await _shop.AddAsync("Sold", null, new Choice(null, null, Stock: 0));
        await _shop.BestSellerAsync(star);
        await _shop.RateAsync(star, 4.5m, 9);

        foreach (var query in new[] { "", "inStock=true&onSale=true&isNew=true&bestSeller=true&minRating=4" })
        {
            var facets = await _shop.FacetsAsync(query);
            foreach (var name in new[] { "inStock", "onSale", "isNew", "bestSeller", "rating4plus" })
            {
                Assert.Equal(1, facets.GetProperty(name).GetInt32());
            }
        }
    }

    [Fact]
    public async Task Categories_count_their_children_and_a_category_page_offers_only_its_own()
    {
        var evening = await _shop.CategoryAsync("Evening", _shop.Catalog.CategoryId);
        var bags = await _shop.CategoryAsync("Bags");
        await _shop.AddAsync("Gown", body => body with { CategoryId = evening });
        await _shop.AddAsync("Dress");
        await _shop.AddAsync("Bag", body => body with { CategoryId = bags });

        var all = await _shop.FacetsAsync("");
        Assert.Equal(["dresses 2", "evening 1", "bags 1"], Counts(all, "categories"));
        Assert.Equal("dresses", all.GetProperty("categories")[1].GetProperty("parent").GetString());
        Assert.Equal(JsonValueKind.Null, all.GetProperty("categories")[0].GetProperty("parent").ValueKind);
        Assert.Equal(["evening 1"], Counts(await _shop.FacetsAsync("category=dresses"), "categories"));
        Assert.Empty(Counts(await _shop.FacetsAsync("category=bags"), "categories"));
        Assert.Equal((HttpStatusCode.NotFound, "CATEGORY_NOT_FOUND"), await _api.ReadPublicFailureAsync("/search/facets?category=none"));
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"),
            await _api.ReadPublicFailureAsync("/search/facets?category=bags&collection=new"));
    }

    [Fact]
    public async Task The_total_is_the_lists_total_and_a_change_shows_at_once()
    {
        await _shop.AddAsync("Linen black", body => body with { Price = 100 }, new Choice("jet", "M"));
        var second = await _shop.AddAsync("Linen red", body => body with { Price = 300 }, new Choice("ruby", "M"));
        await _shop.AddAsync("Velvet", body => body with { Price = 200 }, new Choice("jet", "S"));

        foreach (var query in new[]
        {
            "", "q=linen", "q=linen&sizes=M&maxPrice=200", "category=dresses&colors=jet", "collection=new&inStock=true",
            "collection=best-sellers", "q=linin",
        })
        {
            var list = await _api.ReadPublicAsync("/products?" + query);
            var facets = await _shop.FacetsAsync(query);
            Assert.Equal(list.GetProperty("total").GetInt32(), facets.GetProperty("total").GetInt32());
            Assert.DoesNotContain("stockQuantity", facets.GetRawText(), StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("cost", facets.GetRawText(), StringComparison.OrdinalIgnoreCase);
        }

        await _shop.ArchiveAsync(second);
        Assert.Equal(["jet 2"], Counts(await _shop.FacetsAsync(""), "colors"));
    }

    private static IEnumerable<string> Counts(JsonElement facets, string group, string key = "slug") => facets.GetProperty(group)
        .EnumerateArray().Select(option => $"{option.GetProperty(key).GetString()} {option.GetProperty("count").GetInt32()}");
}
