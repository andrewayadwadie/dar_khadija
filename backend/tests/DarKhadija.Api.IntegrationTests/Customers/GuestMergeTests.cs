using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Scrutor;
using StackExchange.Redis;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>
/// T024 (US1a, FR-005): a guest's lists move into her account, and T021 of 012 her coupon with them. How the lists are
/// joined is in ListMergeTests.
/// </summary>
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

    [Fact]
    public async Task The_code_she_typed_last_goes_into_her_account()
    {
        var (_, variant) = await _catalog.StockedAsync(20);
        await _api.SaveCouponAsync(_api.Terms(), "EID20");
        await _api.SaveCouponAsync(_api.Terms() with { Value = 10 }, "SUMMER");
        var phone = new Shopper(_api);
        (await phone.AddAsync(variant)).Ok();
        (await phone.ApplyCouponAsync("EID20")).Ok();
        await phone.SignInAsync(_api, _messages); // Her account has no bag yet.
        Assert.Equal(("EID20", "APPLIED"), await CouponAsync(phone));

        var withoutCode = new Shopper(_api);
        (await withoutCode.AddAsync(variant)).Ok();
        await withoutCode.SignInAsync(_api, _messages);
        Assert.Equal(("EID20", "APPLIED"), await CouponAsync(phone));

        var laptop = new Shopper(_api);
        (await laptop.AddAsync(variant)).Ok();
        (await laptop.ApplyCouponAsync("SUMMER")).Ok();
        await laptop.SignInAsync(_api, _messages);
        Assert.Equal(("SUMMER", "APPLIED"), await CouponAsync(phone));
        Assert.Equal([(variant, 3)], await phone.CartAsync());

        // The code comes along also when her guest bag has no lines any more.
        var emptied = new Shopper(_api);
        (await emptied.AddAsync(variant)).Ok();
        (await emptied.ApplyCouponAsync("EID20")).Ok();
        (await emptied.RemoveAsync(variant)).Ok();
        await emptied.SignInAsync(_api, _messages);
        Assert.Equal(("EID20", "APPLIED"), await CouponAsync(phone));
        Assert.Equal([(variant, 3)], await phone.CartAsync());
    }

    [Fact]
    public async Task A_code_that_is_for_others_waits_once_she_is_signed_in()
    {
        var (_, variant) = await _catalog.StockedAsync(20);
        await new Shopper(_api).SignInAsync(_api, _messages, "01234567890");
        var sara = await _api.WithDbAsync(db => db.Customers.Select(customer => customer.Id).SingleAsync(TestContext.Current.CancellationToken));
        await _api.SaveCouponAsync(_api.Terms() with { OnlyChosenCustomers = true, CustomerIds = [sara] }, "CHOSEN");
        var shopper = new Shopper(_api);
        (await shopper.AddAsync(variant)).Ok();
        (await shopper.ApplyCouponAsync("CHOSEN")).Ok();
        Assert.Equal(("CHOSEN", "APPLIED"), await CouponAsync(shopper));

        await shopper.SignInAsync(_api, _messages);

        var bag = (await shopper.BagAsync()).Ok().Json;
        Assert.Equal(("CHOSEN", "WAITING"), await CouponAsync(shopper));
        Assert.Equal("COUPON_NOT_FOR_YOU", bag.GetProperty("coupon").GetProperty("problem").GetString());
        Assert.Equal((0m, 1200m), (bag.GetProperty("discount").GetDecimal(), bag.GetProperty("discountedSubtotal").GetDecimal()));
    }

    private static async Task<(string?, string?)> CouponAsync(Shopper shopper)
    {
        var coupon = (await shopper.BagAsync()).Ok().Json.GetProperty("coupon");
        return (coupon.GetProperty("code").GetString(), coupon.GetProperty("status").GetString());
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
        public Task SaveMergedCartAsync(int customerId, StoredCart merged, CancellationToken cancellationToken) =>
            inner.SaveMergedCartAsync(customerId, merged, cancellationToken);

        public Task DeleteAsync(ShopperId guest) => throw new TimeoutException("Redis did not answer.");
    }
}
