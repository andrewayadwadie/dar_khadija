using System.Net;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.Extensions.DependencyInjection;
using StackExchange.Redis;

namespace DarKhadija.Api.IntegrationTests.Shopping;

/// <summary>T020: nobody finds a code by trying (012, FR-016).</summary>
public sealed class CouponTryLimitTests(Backing backing) : IAsyncLifetime
{
    private const int Tries = 10;

    private OrderSetup _shop = null!;
    private int _variant;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        (_, _variant) = await _shop.Catalog.StockedAsync(9);
        await _shop.Api.SaveCouponAsync(_shop.Api.Terms(), "EID20");
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task After_ten_unknown_codes_she_waits_until_ten_minutes_are_over()
    {
        var her = await GuestAsync();
        await TryAsync(her, times: 1);
        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(3));
        await TryAsync(her, times: Tries - 1);

        foreach (var code in new[] { "NOBODY", "EID20" })
        {
            var refused = await her.ApplyCouponAsync(code);
            refused.Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
            Assert.Equal((TimeSpan.FromMinutes(7), "420"), (refused.RetryAfter, refused.Text("retryAfterSeconds")));
        }

        Assert.Equal("", (await her.BagAsync()).Ok().Text("coupon"));
        (await (await GuestAsync()).ApplyCouponAsync("EID20")).Ok(); // Another phone behind the same address.

        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(7));
        (await her.ApplyCouponAsync("EID20")).Ok();
        await TryAsync(her, Tries);
        await AssertWaitsAsync(her);
    }

    [Fact]
    public async Task Only_codes_that_are_not_valid_count()
    {
        await _shop.Api.SaveCouponAsync(_shop.Api.Terms() with { MinItems = 5 }, "MANY");
        await _shop.Api.SaveCouponAsync(_shop.Api.Terms() with { EndsAt = _shop.Api.Clock.UtcNow }, "OVER");
        var her = await GuestAsync();
        for (var time = 0; time < Tries; time++)
        {
            (await her.ApplyCouponAsync("MANY")).Refused(HttpStatusCode.Conflict, "COUPON_MIN_ITEMS");
            (await her.ApplyCouponAsync("OVER")).Refused(HttpStatusCode.Conflict, "COUPON_EXPIRED");
            (await her.ApplyCouponAsync("EID20")).Ok();
        }

        await TryAsync(her, Tries - 1);
        (await her.ApplyCouponAsync("EID20")).Ok();
        await TryAsync(her, times: 1);
        await AssertWaitsAsync(her);
    }

    [Fact]
    public async Task Many_tries_at_once_are_no_way_around_it()
    {
        var her = await GuestAsync();

        var answers = await Task.WhenAll(Enumerable.Range(0, 3 * Tries).Select(number => her.ApplyCouponAsync($"NOBODY-{number}")));

        Assert.Equal(Tries, answers.Count(answer => answer.Code == "COUPON_INVALID"));
        Assert.Equal(2 * Tries, answers.Count(answer => answer.Code == "RATE_LIMITED"));
    }

    [Fact]
    public async Task A_customers_tries_count_on_all_her_devices()
    {
        var phone = await _shop.SignedInAsync();
        (await phone.AddAsync(_variant)).Ok();
        await TryAsync(phone, Tries - 1);
        var laptop = new Shopper(_shop.Api, "10.1.0.2");
        await laptop.SignInAsync(_shop.Api, _shop.Messages);

        await TryAsync(laptop, times: 1);

        await AssertWaitsAsync(phone);
        await AssertWaitsAsync(laptop);
    }

    [Fact]
    public async Task An_address_has_a_hundred_tries_and_is_not_readable_in_redis()
    {
        var guests = await GuestsAsync(Enumerable.Repeat("10.1.0.1", 10));
        await Task.WhenAll(guests.Select(guest => TryAsync(guest, Tries)));

        await AssertWaitsAsync(await GuestAsync());
        (await (await GuestAsync("10.1.0.2")).ApplyCouponAsync("EID20")).Ok();

        var keys = new List<string>();
        await foreach (var key in _shop.Api.Services.GetRequiredService<IConnectionMultiplexer>().GetServers()[0]
            .KeysAsync(pattern: Shopper.Key(_shop.Api, "coupon-tries*").ToString()).WithCancellation(Token))
        {
            keys.Add(key.ToString());
            Assert.InRange((await Shopper.Redis(_shop.Api).KeyTimeToLiveAsync(key))!.Value, TimeSpan.FromMinutes(8), TimeSpan.FromMinutes(10));
        }

        Assert.Equal(guests.Count + 1, keys.Count); // Whoever has no wrong code has no key.
        Assert.All(keys, key =>
        {
            Assert.DoesNotContain("10.1.0.", key, StringComparison.Ordinal);
            Assert.DoesNotContain(guests, guest => key.Contains(guest.GuestId!, StringComparison.OrdinalIgnoreCase));
        });
    }

    [Fact]
    public async Task Another_address_of_the_same_ipv6_network_has_no_tries_of_its_own()
    {
        // One line at home has all of a /64, so each guest has an address that nobody used before.
        await Task.WhenAll((await GuestsAsync(Enumerable.Range(1, 10).Select(host => $"2001:db8:1:2::{host:x}")))
            .Select(guest => TryAsync(guest, Tries)));

        await AssertWaitsAsync(await GuestAsync("2001:db8:1:2:ffff:ffff:ffff:ffff"));
        (await (await GuestAsync("2001:db8:1:3::1")).ApplyCouponAsync("EID20")).Ok();
    }

    private async Task<List<Shopper>> GuestsAsync(IEnumerable<string> addresses)
    {
        var guests = new List<Shopper>();
        foreach (var address in addresses)
        {
            guests.Add(await GuestAsync(address));
        }

        return guests;
    }

    private static async Task TryAsync(Shopper shopper, int times)
    {
        for (var time = 0; time < times; time++)
        {
            (await shopper.ApplyCouponAsync($"NOBODY-{time}")).Refused(HttpStatusCode.Conflict, "COUPON_INVALID");
        }
    }

    private static async Task AssertWaitsAsync(Shopper shopper) =>
        (await shopper.ApplyCouponAsync("EID20")).Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");

    private async Task<Shopper> GuestAsync(string ip = "10.1.0.1")
    {
        var guest = new Shopper(_shop.Api, ip);
        (await guest.AddAsync(_variant)).Ok();
        return guest;
    }
}
