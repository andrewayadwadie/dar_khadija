using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>T045 (013, US3, FR-006): which reviews the section "What our customers say" of the home page has.</summary>
public sealed class HomeReviewsTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;
    private ReviewInbox _inbox = null!;
    private int _dress;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, ReviewSetup.NoLimits);
        _inbox = new ReviewInbox(_shop.Api, _shop.Owner);
        _dress = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Evening dress")));
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Home_fills_the_places_with_the_newest_of_four_and_five_stars()
    {
        List<int> good = [];
        for (var number = 0; number < 7; number++)
        {
            good.Insert(0, await _inbox.PublishAsync(_dress, number % 2 == 0 ? 5 : 4, $"Good {number}"));
            await _inbox.PublishAsync(_dress, 3, $"Fair {number}");
        }

        await SetPlacesAsync(6);
        Assert.Equal(good.Take(6), (await Api.HomeReviewsAsync()).Select(Id));

        // The two of them come first, the one that was featured last at the top, whatever their stars and dates are.
        var fair = (await ReadAsync("stars=3")).Select(Id).Last();
        await FeatureAsync(good[^1]);
        await FeatureAsync(fair);
        Assert.Equal([fair, good[^1], .. good.Take(4)], (await Api.HomeReviewsAsync()).Select(Id));

        (await _inbox.FeatureAsync(await _inbox.OneAsync(fair), false)).Ok();
        Assert.Equal([good[^1], .. good.Take(5)], (await Api.HomeReviewsAsync()).Select(Id));
    }

    [Fact]
    public async Task Home_has_no_more_than_its_places_when_more_are_featured()
    {
        List<int> featured = [];
        for (var number = 0; number < 13; number++)
        {
            var id = await _inbox.PublishAsync(_dress, 1 + (number % 5), $"Featured {number}");
            await FeatureAsync(id);
            featured.Insert(0, id);
        }

        await SetPlacesAsync(12);

        Assert.Equal(featured.Take(12), (await Api.HomeReviewsAsync()).Select(Id));
    }

    [Fact]
    public async Task Home_leaves_the_section_out_when_nothing_fits_it()
    {
        Assert.Null(await Api.ReviewsSectionAsync());

        await _inbox.PublishAsync(_dress, 3, "Not bad");
        await _inbox.SendAsync(_dress, 5, "Waiting");
        Assert.Null(await Api.ReviewsSectionAsync());
        Assert.Single(await ReadAsync());

        // The same card as on the page.
        await _inbox.PublishAsync(_dress, 5, "Lovely");
        var section = Assert.NotNull(await Api.ReviewsSectionAsync());
        Assert.Equal("آراء عملائنا", section.GetProperty("title").GetString());
        Assert.Equal(
            (await ReadAsync("stars=5&lang=ar"))[0].GetRawText(),
            Assert.Single(section.GetProperty("reviews").EnumerateArray().ToList()).GetRawText());
    }

    private async Task FeatureAsync(int id)
    {
        Api.Clock.Advance(TimeSpan.FromSeconds(1));
        (await _inbox.FeatureAsync(await _inbox.OneAsync(id))).Ok();
    }

    private async Task SetPlacesAsync(int count)
    {
        var sections = (await _shop.Owner.GetAsync("/home-sections")).Ok().Json.GetProperty("sections").EnumerateArray()
            .Select(item => (Type: item.GetProperty("type").GetString(), Body: item.Deserialize<HomeSectionBody>(JsonSerializerOptions.Web)!))
            .Select(section => section.Type == "CustomerReviews" ? section.Body with { ItemCount = count } : section.Body);
        (await _shop.Owner.PutAsync("/home-sections", new HomeSectionsBody([.. sections]))).Ok();
    }

    private async Task<List<JsonElement>> ReadAsync(string query = "") =>
        [.. (await Api.ReadPublicAsync($"/reviews?{query}")).GetProperty("items").EnumerateArray()];
}
