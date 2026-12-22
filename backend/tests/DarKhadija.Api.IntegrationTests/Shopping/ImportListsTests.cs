using System.Net;
using System.Text;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.Extensions.Hosting;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Shopping;

/// <summary>T006: the lists 006 kept in the browser move to the server once (009, FR-011).</summary>
public sealed class ImportListsTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;
    private Shopper _shopper = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
        _shopper = new Shopper(_api);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Copies_both_lists_and_changes_nothing_when_sent_again()
    {
        var (oldest, first) = await _catalog.StockedAsync(40, "First dress");
        var (newest, second) = await _catalog.StockedAsync(40, "Second dress");

        var imported = (await _shopper.ImportAsync([oldest, newest], (first, 2), (second, 1))).Ok();

        Assert.Equal("no-store", imported.CacheControl);
        Assert.Equal([newest, oldest], Shopper.Favorites(imported));
        Assert.Equal([(first, 2), (second, 1)], Shopper.Cart(imported).Order());
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var again = (await _shopper.ImportAsync([oldest, newest], (first, 2), (second, 1))).Ok();
        Assert.Equal(imported.Body, again.Body);
        Assert.Equal(imported.Body, (await _shopper.SendAsync(HttpMethod.Get, "/shopper")).Body);
    }

    [Fact]
    public async Task Two_tabs_at_once_copy_the_lists_once()
    {
        var (product, variant) = await _catalog.StockedAsync(40);
        (await _shopper.AddAsync(variant)).Ok();

        await Task.WhenAll(ImportAsync(), ImportAsync());

        Assert.Equal([(variant, 4)], await _shopper.CartAsync());
        Assert.Equal([product], await _shopper.FavoritesAsync());

        async Task ImportAsync() =>
            (await new Shopper(_api) { GuestId = _shopper.GuestId }.ImportAsync([product], (variant, 4))).Ok();
    }

    [Fact]
    public async Task The_larger_quantity_wins()
    {
        var (_, more) = await _catalog.StockedAsync(40, "First dress");
        var (_, fewer) = await _catalog.StockedAsync(40, "Second dress");
        (await _shopper.AddAsync(more, 2)).Ok();
        (await _shopper.AddAsync(fewer, 5)).Ok();

        var imported = (await _shopper.ImportAsync([], (more, 6), (fewer, 3), (more, 1))).Ok();

        Assert.Equal([(more, 6), (fewer, 5)], Shopper.Cart(imported).Order());
    }

    [Fact]
    public async Task Lines_are_capped_by_the_stock_and_ten()
    {
        var (_, few) = await _catalog.StockedAsync(3, "Few dress");
        var (_, seven) = await _catalog.StockedAsync(7, "Seven dress");
        var (_, plenty) = await _catalog.StockedAsync(40, "Plenty dress");

        var imported = (await _shopper.ImportAsync([], (few, 9), (seven, 9), (plenty, int.MaxValue))).Ok();

        Assert.Equal([(few, 3), (seven, 7), (plenty, 10)], Shopper.Cart(imported).Order());
    }

    [Fact]
    public async Task A_quantity_above_the_stock_that_she_already_has_is_not_lowered()
    {
        var (_, variant) = await _catalog.StockedAsync(6);
        (await _shopper.AddAsync(variant, 5)).Ok();
        await _catalog.AdjustStockAsync(variant, -4);

        var imported = (await _shopper.ImportAsync([], (variant, 6))).Ok();

        Assert.Equal([(variant, 5)], Shopper.Cart(imported)); // Reading the bag says it, with a notice (US3).
    }

    [Fact]
    public async Task Full_lists_take_what_fits_and_the_newest_favourites_first()
    {
        var (older, variant) = await _catalog.StockedAsync(8, "Older dress");
        var newer = Id(await _catalog.PublishedAsync(_catalog.Body("Newer dress")));
        await _shopper.KeepFavoritesAsync(Enumerable.Range(1_000_000, 199));
        await Shopper.Redis(_api).HashSetAsync(
            _shopper.CartKey, [.. Enumerable.Range(1_000_000, 30).Select(id => new StackExchange.Redis.HashEntry(id, "1|10.00|0"))]);

        var imported = (await _shopper.ImportAsync([older, newer], (variant, 1))).Ok();

        Assert.Equal([newer], Shopper.Favorites(imported));
        Assert.DoesNotContain(Shopper.Cart(imported), line => line.VariantId == variant);
    }

    /// <summary>The browser's copy had no limit, and refusing it would keep it there for good.</summary>
    [Fact]
    public async Task A_copy_with_thousands_of_products_is_taken()
    {
        var product = Id(await _catalog.PublishedAsync());

        var imported = (await _shopper.ImportAsync([product, .. Enumerable.Range(product + 1, 3000)])).Ok();

        Assert.Equal([product], Shopper.Favorites(imported));
    }

    [Fact]
    public async Task Unknown_hidden_and_sold_out_ones_are_dropped_without_a_message()
    {
        var (_, onSale, off, retired) = await _catalog.MixedAsync();
        var (soldOut, soldOutVariant) = await _catalog.StockedAsync(0, "Sold out dress");
        var (archived, archivedVariant) = await _catalog.StockedAsync(8, "Archived dress");
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();

        var imported = (await _shopper.ImportAsync(
            [archived, int.MaxValue, soldOut],
            (onSale, 1), (off, 1), (retired, 1), (soldOutVariant, 1), (archivedVariant, 1), (int.MaxValue, 1))).Ok();

        Assert.Equal([soldOut], Shopper.Favorites(imported)); // Sold out, but still a favourite.
        Assert.Equal([(onSale, 1)], Shopper.Cart(imported));
    }

    [Fact]
    public async Task Nothing_to_copy_starts_no_guest()
    {
        var nothing = (await _shopper.ImportAsync([])).Ok();
        var onlyUnknown = (await _shopper.ImportAsync([int.MaxValue], (int.MaxValue, 1))).Ok();

        Assert.Empty(nothing.SetCookies);
        Assert.Empty(onlyUnknown.SetCookies);
    }

    [Fact]
    public async Task Bad_ids_and_quantities_are_refused_and_nothing_is_saved()
    {
        var (product, variant) = await _catalog.StockedAsync(8);

        (await _shopper.ImportAsync([product, 0])).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.ImportAsync([product], (-1, 1))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.ImportAsync([product], (variant, 0))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.SendAsync(HttpMethod.Post, "/shopper/import", new { favorites = "one", cart = "none" }))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        Assert.Null(_shopper.GuestId);
    }

    /// <summary>On a real server, because the test server does not enforce the limit.</summary>
    [Fact]
    public async Task A_body_over_16_KB_is_refused()
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis) { EnvironmentName = Environments.Production };
        api.UseKestrel(0);
        using var client = api.CreateClient();
        using var body = new StringContent(
            $$"""{ "favorites": [{{string.Join(',', Enumerable.Repeat("1000000", 2100))}}], "cart": [] }""", Encoding.UTF8, "application/json");

        using var response = await client.PostAsync(new Uri("/api/v1/shopper/import", UriKind.Relative), body, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
    }
}
