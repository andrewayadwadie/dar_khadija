using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Shopping;

public sealed class FavoriteListTests(Backing backing) : IAsyncLifetime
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
    public async Task Visible_favourites_are_paged_newest_first_and_hidden_ones_do_not_count()
    {
        var oldest = Id(await _catalog.PublishedAsync(_catalog.Body("First dress")));
        var hidden = Id(await _catalog.PublishedAsync(_catalog.Body("Hidden dress")));
        var newest = Id(await _catalog.PublishedAsync(_catalog.Body("Last dress")));
        foreach (var product in new[] { oldest, hidden, newest })
        {
            (await _shopper.SaveFavoriteAsync(product)).Ok();
            _api.Clock.Advance(TimeSpan.FromMinutes(1));
        }

        (await _owner.PostAsync($"/products/{hidden}/archive")).Ok();
        var first = (await ReadAsync("/favorites?page=1&pageSize=1")).Ok();
        var second = (await ReadAsync("/favorites?page=2&pageSize=1")).Ok();
        var third = (await ReadAsync("/favorites?page=3&pageSize=1")).Ok();

        Assert.Equal("no-store", first.CacheControl);
        AssertPage(first.Json, 1, 2, newest);
        AssertPage(second.Json, 2, 2, oldest);
        AssertPage(third.Json, 3, 2);
        (await _owner.PostAsync($"/products/{hidden}/publish")).Ok();
        AssertPage((await ReadAsync("/favorites?page=2&pageSize=1")).Ok().Json, 2, 3, hidden);
    }

    [Fact]
    public async Task Cards_use_current_price_availability_and_language()
    {
        var (product, variant) = await _catalog.StockedAsync(8, "Silk dress");
        (await _shopper.SaveFavoriteAsync(product)).Ok();

        var before = (await ReadAsync("/favorites?lang=en")).Ok().Json.GetProperty("items")[0];
        Assert.Equal("Silk dress", before.GetProperty("name").GetString());
        Assert.Equal(1200m, before.GetProperty("price").GetDecimal());
        Assert.True(before.GetProperty("inStock").GetBoolean());

        await _api.SaveAsync(async db =>
        {
            await db.Database.ExecuteSqlAsync(
                $"UPDATE Products SET Price = 1100 WHERE Id = {product}", TestContext.Current.CancellationToken);
            return 0;
        });
        await _catalog.AdjustStockAsync(variant, -8);

        var ar = (await ReadAsync("/favorites?lang=ar")).Ok().Json.GetProperty("items")[0];
        Assert.Equal("فستان سهرة", ar.GetProperty("name").GetString());
        Assert.Equal("فساتين", ar.GetProperty("categoryName").GetString());
        Assert.Equal(1100m, ar.GetProperty("price").GetDecimal());
        Assert.False(ar.GetProperty("inStock").GetBoolean());
        Assert.Contains(ar.GetProperty("badges").EnumerateArray(), badge => badge.GetString() == "SoldOut");
    }

    [Fact]
    public async Task Without_a_cookie_returns_an_empty_page_without_setting_one()
    {
        var answer = (await ReadAsync("/favorites?page=2&pageSize=1")).Ok();

        AssertPage(answer.Json, 2, 0);
        Assert.Equal("no-store", answer.CacheControl);
        Assert.Empty(answer.SetCookies);
        Assert.Null(_shopper.GuestId);
    }

    [Theory]
    [InlineData("/favorites?page=0")]
    [InlineData("/favorites?page=2147483647")]
    [InlineData("/favorites?pageSize=0")]
    [InlineData("/favorites?pageSize=49")]
    public async Task Invalid_pages_are_refused(string path) =>
        (await ReadAsync(path)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

    private Task<Answer> ReadAsync(string path) => _shopper.SendAsync(HttpMethod.Get, path);

    private static void AssertPage(JsonElement json, int page, int total, params int[] ids)
    {
        Assert.Equal(page, json.GetProperty("page").GetInt32());
        Assert.Equal(1, json.GetProperty("pageSize").GetInt32());
        Assert.Equal(total, json.GetProperty("total").GetInt32());
        Assert.Equal(ids, json.GetProperty("items").EnumerateArray().Select(Id));
    }
}
