using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T023 (FR-005a): what 009 promises a guest holds for a customer too, on every device of hers.</summary>
public sealed class CustomerListsTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeOtpSender _messages = new();

    private AdminApi _api = null!;

    private CatalogSetup _catalog = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        // One new guest per address, so a customer who were counted as one would be refused.
        _api = await AdminApi.StartAsync(
            backing,
            services: services => services.AddSingleton<IOtpSender>(_messages),
            settings: new() { ["Shopping:NewGuestsPer10Minutes"] = "1" });
        _catalog = await CatalogSetup.StartAsync(await _api.SignInAsOwnerAsync());
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Two_devices_share_one_bag()
    {
        var (_, variant) = await _catalog.StockedAsync(20);
        var (_, other) = await _catalog.StockedAsync(20, "Linen dress");
        var phone = await CustomerAsync();
        var laptop = await CustomerAsync();

        var added = (await phone.AddAsync(variant, 2)).Ok();
        Assert.Equal(("2", "2"), (added.Text("quantity"), added.Text("itemsCount")));
        Assert.Equal("3", (await laptop.AddAsync(other)).Ok().Text("itemsCount"));
        (await laptop.ChangeAsync(variant, 5)).Ok();
        Assert.Equal([(other, 1), (variant, 5)], await phone.CartAsync()); // The newest line first.

        (await phone.RemoveAsync(variant)).Ok();
        (await phone.RemoveAsync(variant)).Ok(); // A missing line is fine.
        Assert.Equal([(other, 1)], await laptop.CartAsync());
        AssertNoGuest(phone, laptop);
    }

    [Fact]
    public async Task Two_adds_at_once_lose_no_piece()
    {
        var (_, variant) = await _catalog.StockedAsync(20);
        var devices = new[] { await CustomerAsync(), await CustomerAsync() };

        var answers = await Task.WhenAll(devices.Select(device => device.AddAsync(variant)));

        Assert.All(answers, answer => answer.Ok());
        Assert.Equal([(variant, 2)], await devices[0].CartAsync());
    }

    [Fact]
    public async Task A_changed_price_is_noticed_until_she_has_seen_it()
    {
        var (_, variant) = await _catalog.StockedAsync(20);
        var phone = await CustomerAsync();
        var laptop = await CustomerAsync();
        (await phone.AddAsync(variant)).Ok();
        var price = Line(await phone.BagAsync()).GetProperty("unitPrice").GetDecimal();
        await _api.WithDbAsync(db => db.Set<CartItem>()
            .ExecuteUpdateAsync(set => set.SetProperty(item => item.PriceSeen, price + 50), Token));

        Assert.Equal(price + 50, Line(await phone.BagAsync()).GetProperty("previousUnitPrice").GetDecimal());
        Assert.Equal(price + 50, Line(await laptop.BagAsync()).GetProperty("previousUnitPrice").GetDecimal());
        (await phone.SeenAsync((variant, price, 1))).Ok();
        Assert.Equal(JsonValueKind.Null, Line(await laptop.BagAsync()).GetProperty("previousUnitPrice").ValueKind);
    }

    [Fact]
    public async Task The_31st_line_is_refused()
    {
        var shopper = await CustomerAsync();
        var variants = await _catalog.ThirtyOneVariantsAsync();
        foreach (var variant in variants[..CartLimits.MaxLines])
        {
            (await shopper.AddAsync(variant)).Ok();
        }

        (await shopper.AddAsync(variants[^1])).Refused(HttpStatusCode.Conflict, "CART_LIMIT_LINES");
        (await shopper.AddAsync(variants[0])).Ok();
        Assert.Equal(CartLimits.MaxLines, (await shopper.CartAsync()).Length);
    }

    [Fact]
    public async Task Two_devices_share_the_favourites()
    {
        var (first, _) = await _catalog.StockedAsync(20);
        var (second, _) = await _catalog.StockedAsync(20, "Linen dress");
        var phone = await CustomerAsync();
        var laptop = await CustomerAsync();

        (await phone.SaveFavoriteAsync(first)).Ok();
        _api.Clock.Advance(TimeSpan.FromSeconds(1));
        (await laptop.SaveFavoriteAsync(second)).Ok();
        (await laptop.SaveFavoriteAsync(first)).Ok(); // Saved already, so it keeps its place.
        Assert.Equal([second, first], await phone.FavoritesAsync());

        (await phone.RemoveFavoriteAsync(second)).Ok();
        (await phone.RemoveFavoriteAsync(second)).Ok();
        Assert.Equal([first], await laptop.FavoritesAsync());
        AssertNoGuest(phone, laptop);
    }

    [Fact]
    public async Task The_201st_favourite_is_refused()
    {
        var (product, _) = await _catalog.StockedAsync(20);
        var shopper = await CustomerAsync();
        await _api.WithDbAsync(async db =>
        {
            var customer = await db.Customers.SingleAsync(Token);
            db.AddRange(Enumerable.Range(1, CartLimits.MaxFavorites)
                .Select(index => new Favorite(customer.Id, 100_000 + index, _api.Clock.UtcNow)));
            return await db.SaveChangesAsync(Token);
        });

        (await shopper.SaveFavoriteAsync(product)).Refused(HttpStatusCode.Conflict, "FAVORITES_LIMIT");
    }

    [Fact]
    public async Task Lists_the_browser_kept_are_imported_into_the_account()
    {
        var (product, variant) = await _catalog.StockedAsync(20);
        var phone = await CustomerAsync();
        (await phone.AddAsync(variant, 2)).Ok();

        for (var sent = 0; sent < 2; sent++) // A second time changes nothing.
        {
            (await phone.ImportAsync([product], (variant, 4))).Ok();
        }

        var laptop = await CustomerAsync();
        Assert.Equal([(variant, 4)], await laptop.CartAsync());
        Assert.Equal([product], await laptop.FavoritesAsync());
        AssertNoGuest(phone);
    }

    [Fact]
    public async Task A_session_that_ended_is_neither_a_guest_nor_starts_one()
    {
        var (product, variant) = await _catalog.StockedAsync(20);
        var shopper = await CustomerAsync();
        _api.Clock.Advance(TimeSpan.FromMinutes(16)); // The access token's time.
        shopper.GuestId = ShopperId.NewGuest().Value;
        var guestId = shopper.GuestId;
        Func<Task<Answer>>[] calls =
        [
            () => shopper.SendAsync(HttpMethod.Get, "/shopper"),
            () => shopper.BagAsync(),
            () => shopper.AddAsync(variant),
            () => shopper.ChangeAsync(variant, 2),
            () => shopper.SeenAsync((variant, 100m, 1)),
            () => shopper.RemoveAsync(variant),
            () => shopper.SendAsync(HttpMethod.Get, "/favorites?lang=en"),
            () => shopper.SaveFavoriteAsync(product),
            () => shopper.RemoveFavoriteAsync(product),
            () => shopper.ImportAsync([product], (variant, 1)),
        ];

        for (var cookies = 0; cookies < 2; cookies++)
        {
            foreach (var call in calls)
            {
                var answer = await call();
                answer.Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
                Assert.Empty(answer.SetCookies);
                Assert.Equal("no-store", answer.CacheControl);
            }

            shopper.SessionCookies.Remove("dk_access"); // The second time only the marker is left.
        }

        Assert.Equal(guestId, shopper.GuestId);
        shopper.SessionCookies.Clear();
        Assert.Empty(await shopper.CartAsync());
        Assert.Empty(await shopper.FavoritesAsync());
    }

    /// <summary>Another device of the same customer.</summary>
    private async Task<Shopper> CustomerAsync()
    {
        var shopper = new Shopper(_api);
        await shopper.SignInAsync(_api, _messages);
        return shopper;
    }

    private static JsonElement Line(Answer bag) => Assert.Single(bag.Ok().Json.GetProperty("lines").EnumerateArray());

    private static void AssertNoGuest(params Shopper[] shoppers) => Assert.All(shoppers, shopper => Assert.Null(shopper.GuestId));
}
