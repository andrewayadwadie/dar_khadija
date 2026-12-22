using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Shopping;

/// <summary>T005: saving and removing favourites (009, FR-003, FR-009).</summary>
public sealed class FavoriteWriteTests(Backing backing) : IAsyncLifetime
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
    public async Task Saving_and_removing_can_be_repeated()
    {
        var first = Id(await _catalog.PublishedAsync(_catalog.Body("First dress")));
        var second = Id(await _catalog.PublishedAsync(_catalog.Body("Second dress")));

        var saved = await _shopper.SaveFavoriteAsync(first);
        Assert.Equal((HttpStatusCode.NoContent, "no-store"), (saved.Status, saved.CacheControl));
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await _shopper.SaveFavoriteAsync(second)).Ok();
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await _shopper.SaveFavoriteAsync(first)).Ok(); // Again, so it keeps its place.
        Assert.Equal([second, first], await _shopper.FavoritesAsync());

        var removed = await _shopper.RemoveFavoriteAsync(first);
        Assert.Equal((HttpStatusCode.NoContent, "no-store"), (removed.Status, removed.CacheControl));
        (await _shopper.RemoveFavoriteAsync(first)).Ok();
        Assert.Equal([second], await _shopper.FavoritesAsync());
    }

    [Fact]
    public async Task Hidden_and_unknown_products_are_not_found()
    {
        var draft = Id(await _catalog.CreateAsync());

        (await _shopper.SaveFavoriteAsync(draft)).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
        (await _shopper.SaveFavoriteAsync(int.MaxValue)).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
        (await _shopper.SaveFavoriteAsync(0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.RemoveFavoriteAsync(0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task The_201st_is_refused_until_one_is_removed()
    {
        var product = Id(await _catalog.PublishedAsync());
        await _shopper.KeepFavoritesAsync(Enumerable.Range(1_000_000, 200));

        (await _shopper.SaveFavoriteAsync(product)).Refused(HttpStatusCode.Conflict, "FAVORITES_LIMIT");
        (await _shopper.RemoveFavoriteAsync(1_000_000)).Ok();
        (await _shopper.SaveFavoriteAsync(product)).Ok();
        (await _shopper.SaveFavoriteAsync(product)).Ok(); // Full again, but this one is already saved.

        Assert.Equal([product], await _shopper.FavoritesAsync());
    }

    [Fact]
    public async Task A_product_hidden_later_leaves_the_list_and_comes_back_with_it()
    {
        var product = Id(await _catalog.PublishedAsync());
        (await _shopper.SaveFavoriteAsync(product)).Ok();

        (await _owner.PostAsync($"/products/{product}/archive")).Ok();
        Assert.Empty(await _shopper.FavoritesAsync());

        (await _owner.PostAsync($"/products/{product}/publish")).Ok();
        Assert.Equal([product], await _shopper.FavoritesAsync());
    }
}
