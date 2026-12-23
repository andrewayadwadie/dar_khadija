using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Shopping;
using Microsoft.Extensions.DependencyInjection;
using Scrutor;
using StackExchange.Redis;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T024 (US1a, FR-005): a guest's lists move into her account. How they are joined is in ListMergeTests.</summary>
public sealed class GuestMergeTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeOtpSender _messages = new();

    private AdminApi _api = null!;

    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync() => await StartAsync();

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Registering_takes_the_guest_lists_along()
    {
        var (product, variant) = await _catalog.StockedAsync(6);
        var shopper = new Shopper(_api);
        (await shopper.AddAsync(variant, 3)).Ok();
        (await shopper.SaveFavoriteAsync(product)).Ok();
        RedisKey[] keys = [shopper.CartKey, shopper.FavoritesKey];
        Assert.Equal(2, await Shopper.Redis(_api).KeyExistsAsync(keys));

        var answer = await shopper.SignInAsync(_api, _messages);

        Assert.Contains(answer.SetCookies, cookie => cookie.StartsWith("guest_id=;", StringComparison.Ordinal)
            && cookie.Contains("path=/api/v1", StringComparison.OrdinalIgnoreCase));
        Assert.Null(shopper.GuestId);
        Assert.Equal(0, await Shopper.Redis(_api).KeyExistsAsync(keys));
        Assert.Equal([(variant, 3)], await shopper.CartAsync());
        Assert.Equal([product], await shopper.FavoritesAsync());
    }

    [Fact]
    public async Task Signing_in_joins_the_lists_of_the_account()
    {
        var (dress, shared) = await _catalog.StockedAsync(20);
        var (scarf, own) = await _catalog.StockedAsync(20, "Silk scarf");
        var (coat, _) = await _catalog.StockedAsync(20, "Wool coat");
        var phone = new Shopper(_api);
        await phone.SignInAsync(_api, _messages);
        (await phone.AddAsync(shared, 2)).Ok();
        (await phone.AddAsync(own)).Ok();
        (await phone.SaveFavoriteAsync(dress)).Ok();
        (await phone.SaveFavoriteAsync(scarf)).Ok();

        var laptop = new Shopper(_api);
        (await laptop.AddAsync(shared)).Ok();
        (await laptop.SaveFavoriteAsync(coat)).Ok();
        (await laptop.SaveFavoriteAsync(dress)).Ok();
        await laptop.SignInAsync(_api, _messages);

        foreach (var device in new[] { phone, laptop })
        {
            Assert.Equal([(shared, 3), (own, 1)], (await device.CartAsync()).OrderBy(line => line.VariantId));
            Assert.Equal([dress, scarf, coat], (await device.FavoritesAsync()).Order());
        }
    }

    [Fact]
    public async Task Another_sign_in_adds_nothing_unless_she_added_something()
    {
        var (_, variant) = await _catalog.StockedAsync(20);
        var shopper = new Shopper(_api);
        (await shopper.AddAsync(variant, 2)).Ok();
        var guestId = shopper.GuestId;
        await shopper.SignInAsync(_api, _messages);

        // The answer never reached this browser: it still has the guest's cookie and no session.
        var again = new Shopper(_api) { GuestId = guestId };
        await again.SignInAsync(_api, _messages);
        Assert.Equal([(variant, 2)], await again.CartAsync());

        // Or she went on as that guest for a while.
        var later = new Shopper(_api) { GuestId = guestId };
        (await later.AddAsync(variant)).Ok();
        await later.SignInAsync(_api, _messages);
        Assert.Equal([(variant, 3)], await later.CartAsync());
    }

    [Fact]
    public async Task What_does_not_fit_is_said_and_the_account_keeps_what_it_had()
    {
        var variants = await _catalog.ThirtyOneVariantsAsync();
        var phone = new Shopper(_api);
        foreach (var variant in variants[..CartLimits.MaxLines])
        {
            (await phone.AddAsync(variant)).Ok();
        }

        Assert.Equal("False", (await phone.SignInAsync(_api, _messages)).Text("listsFull"));

        var laptop = new Shopper(_api);
        (await laptop.AddAsync(variants[0])).Ok();
        (await laptop.AddAsync(variants[^1])).Ok();
        Assert.Equal("True", (await laptop.SignInAsync(_api, _messages)).Text("listsFull"));

        var bag = (await laptop.CartAsync()).ToDictionary(line => line.VariantId, line => line.Quantity);
        Assert.Equal(variants[..CartLimits.MaxLines].Order(), bag.Keys.Order());
        Assert.Equal(2, bag[variants[0]]);
    }

    [Fact]
    public async Task A_registration_that_fails_leaves_the_guest_lists()
    {
        var (product, variant) = await _catalog.StockedAsync(8);
        var guest = new Shopper(_api);
        (await guest.AddAsync(variant, 2)).Ok();
        (await guest.SaveFavoriteAsync(product)).Ok();
        var token = (await guest.ProveAsync(_messages)).Text("registrationToken");
        await new Shopper(_api).SignInAsync(_api, _messages); // Someone else is faster with the same phone.

        (await guest.RegisterAsync(token)).Refused(HttpStatusCode.Conflict, "PHONE_TAKEN");

        Assert.NotNull(guest.GuestId);
        Assert.Equal([(variant, 2)], await guest.CartAsync());
        Assert.Equal([product], await guest.FavoritesAsync());
    }

    [Fact]
    public async Task She_is_signed_in_even_when_the_guest_lists_cannot_be_deleted()
    {
        await _api.DisposeAsync();
        await StartAsync(services => services.Decorate<IGuestLists, ListsThatStay>());
        var (_, variant) = await _catalog.StockedAsync(8);
        var shopper = new Shopper(_api);
        (await shopper.AddAsync(variant, 2)).Ok();

        await shopper.SignInAsync(_api, _messages);

        Assert.Null(shopper.GuestId); // Without it nobody finds those lists again.
        Assert.Equal([(variant, 2)], await shopper.CartAsync());
    }

    private async Task StartAsync(Action<IServiceCollection>? services = null)
    {
        _api = await AdminApi.StartAsync(backing, services: all =>
        {
            all.AddSingleton<IOtpSender>(_messages);
            services?.Invoke(all);
        });
        _catalog = await CatalogSetup.StartAsync(await _api.SignInAsOwnerAsync());
    }

    private sealed class ListsThatStay(IGuestLists inner) : IGuestLists
    {
        public Task SaveMergedCartAsync(int customerId, IReadOnlyList<CartLine> merged, CancellationToken cancellationToken) =>
            inner.SaveMergedCartAsync(customerId, merged, cancellationToken);

        public Task DeleteAsync(ShopperId guest) => throw new TimeoutException("Redis did not answer.");
    }
}
