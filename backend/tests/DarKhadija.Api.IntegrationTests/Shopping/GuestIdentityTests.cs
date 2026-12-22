using System.Net;
using System.Text.RegularExpressions;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;
using StackExchange.Redis;

namespace DarKhadija.Api.IntegrationTests.Shopping;

/// <summary>T003: who a guest is, how long she is remembered and how many new ones an address may start (009, FR-001, FR-012).</summary>
public sealed class GuestIdentityTests(Backing backing) : IAsyncLifetime
{
    private const string TrustedProxy = "10.50.0.1";

    private static readonly TimeSpan AlmostAMonth = TimeSpan.FromDays(30) - TimeSpan.FromMinutes(1);

    private readonly LogCapture _logs = new();
    private AdminApi _api = null!;
    private CatalogSetup _catalog = null!;
    private int _product;
    private int _variant;

    public async ValueTask InitializeAsync()
    {
        _api = await StartAsync(backing.Redis);
        _catalog = await CatalogSetup.StartAsync(await _api.SignInAsOwnerAsync());
        (_product, _variant) = await _catalog.StockedAsync(40);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Reading_without_a_cookie_starts_no_guest()
    {
        var shopper = new Shopper(_api);

        var state = (await shopper.SendAsync(HttpMethod.Get, "/shopper")).Ok();

        Assert.Empty(state.SetCookies);
        Assert.Equal("no-store", state.CacheControl);
        Assert.Empty(Shopper.Favorites(state));
        Assert.Empty(Shopper.Cart(state));
        Assert.Empty(await GuestKeysAsync());
    }

    [Fact]
    public async Task The_first_write_sets_the_cookie_and_the_next_one_keeps_the_same_guest()
    {
        var shopper = new Shopper(_api);

        var first = (await shopper.AddAsync(_variant)).Ok();

        AssertCookie(Assert.Single(first.SetCookies));
        var guest = shopper.GuestId;
        AssertCookie(Assert.Single((await shopper.SaveFavoriteAsync(_product)).Ok().SetCookies));
        Assert.Equal(guest, shopper.GuestId);
        Assert.Equal([(_variant, 1)], await shopper.CartAsync());
        Assert.Equal([_product], await shopper.FavoritesAsync());
        Assert.Equal(2, (await GuestKeysAsync()).Count);
    }

    [Fact]
    public async Task A_refused_write_starts_no_guest()
    {
        var shopper = new Shopper(_api);

        Assert.Empty((await shopper.AddAsync(int.MaxValue)).SetCookies);
        Assert.Empty((await shopper.SaveFavoriteAsync(int.MaxValue)).SetCookies);
        Assert.Empty((await shopper.RemoveFavoriteAsync(_product)).Ok().SetCookies);

        Assert.Empty(await GuestKeysAsync());
    }

    [Theory]
    [InlineData("not-a-guid")]
    [InlineData("00000000000000000000000000000000")]
    public async Task A_bad_value_counts_as_no_cookie(string value)
    {
        var shopper = new Shopper(_api) { GuestId = value };
        Assert.Empty((await shopper.SendAsync(HttpMethod.Get, "/shopper")).Ok().SetCookies);

        (await shopper.AddAsync(_variant)).Ok();

        Assert.NotEqual(value, shopper.GuestId);
        Assert.Equal([(_variant, 1)], await shopper.CartAsync());
    }

    [Fact]
    public async Task A_write_and_the_state_read_keep_both_lists_for_another_30_days()
    {
        var shopper = new Shopper(_api);
        (await shopper.AddAsync(_variant)).Ok();
        (await shopper.SaveFavoriteAsync(_product)).Ok();

        foreach (var call in (Func<Task<Answer>>[])
            [
                () => shopper.SendAsync(HttpMethod.Get, "/shopper"),
                () => shopper.AddAsync(_variant),
                () => shopper.SaveFavoriteAsync(_product),
                () => shopper.RemoveFavoriteAsync(int.MaxValue),
                () => shopper.ImportAsync([_product], (_variant, 5)),
            ])
        {
            await Shopper.Redis(_api).KeyExpireAsync(shopper.CartKey, TimeSpan.FromMinutes(5));
            await Shopper.Redis(_api).KeyExpireAsync(shopper.FavoritesKey, TimeSpan.FromMinutes(5));

            AssertCookie(Assert.Single((await call()).Ok().SetCookies));

            Assert.True(await Shopper.Redis(_api).KeyTimeToLiveAsync(shopper.CartKey) > AlmostAMonth);
            Assert.True(await Shopper.Redis(_api).KeyTimeToLiveAsync(shopper.FavoritesKey) > AlmostAMonth);
        }
    }

    [Fact]
    public async Task An_expired_guest_has_empty_lists()
    {
        var shopper = new Shopper(_api);
        (await shopper.AddAsync(_variant)).Ok();
        (await shopper.SaveFavoriteAsync(_product)).Ok();

        await Shopper.Redis(_api).KeyDeleteAsync([shopper.CartKey, shopper.FavoritesKey]);

        Assert.Empty(await shopper.CartAsync());
        Assert.Empty(await shopper.FavoritesAsync());
    }

    [Fact]
    public async Task An_address_starts_a_limited_number_of_guests_also_with_invented_ids()
    {
        var known = new Shopper(_api);
        (await known.AddAsync(_variant)).Ok();
        (await new Shopper(_api).SaveFavoriteAsync(_product)).Ok();
        (await Invented().ImportAsync([_product])).Ok();

        (await new Shopper(_api).AddAsync(_variant)).Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
        (await Invented().AddAsync(_variant)).Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
        (await Invented().SaveFavoriteAsync(_product)).Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
        (await Invented().ImportAsync([_product])).Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");

        // A guest who has something, a call that never starts one, and another address go on as before.
        (await known.AddAsync(_variant)).Ok();
        (await known.SaveFavoriteAsync(_product)).Ok();
        (await new Shopper(_api).RemoveFavoriteAsync(_product)).Ok();
        (await new Shopper(_api, "10.1.0.2").AddAsync(_variant)).Ok();

        Shopper Invented() => new(_api) { GuestId = Guid.NewGuid().ToString("N") };
    }

    [Fact]
    public async Task Shoppers_behind_a_trusted_proxy_have_their_own_limits()
    {
        await StartGuestsAsync(3, TrustedProxy, "41.0.0.1");
        (await new Shopper(_api, TrustedProxy, "41.0.0.1").AddAsync(_variant)).Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");

        (await new Shopper(_api, TrustedProxy, "41.0.0.2").AddAsync(_variant)).Ok();

        // What she writes in the header herself stays to the left of what the proxies add.
        (await new Shopper(_api, TrustedProxy, "41.0.0.9, 41.0.0.1, 10.50.0.2").AddAsync(_variant))
            .Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
    }

    [Fact]
    public async Task An_untrusted_caller_cannot_name_another_address()
    {
        await StartGuestsAsync(1, "10.60.0.1", "41.0.0.1");
        await StartGuestsAsync(1, "10.60.0.1", "41.0.0.2");
        await StartGuestsAsync(1, "10.60.0.1", "41.0.0.3");

        (await new Shopper(_api, "10.60.0.1", "41.0.0.4").AddAsync(_variant)).Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
    }

    [Fact]
    public async Task The_id_is_in_no_log_line_also_when_redis_fails()
    {
        var parts = backing.Redis.Split(',')[0].Split(':');
        using var forwarder = new TcpForwarder($"{parts[0]},{parts[1]}");
        forwarder.Open();
        await using var api = await StartAsync($"127.0.0.1:{forwarder.Port},connectTimeout=500");
        var (product, variant) = await (await CatalogSetup.StartAsync(await api.SignInAsOwnerAsync())).StockedAsync(40);
        var shopper = new Shopper(api);
        (await shopper.AddAsync(variant)).Ok();
        (await shopper.SaveFavoriteAsync(product)).Ok();
        (await shopper.AddAsync(variant, 10)).Refused(HttpStatusCode.Conflict, "CART_LIMIT_QUANTITY");
        Assert.NotEmpty(await shopper.CartAsync());
        forwarder.Close();
        (await shopper.AddAsync(variant)).Refused(HttpStatusCode.ServiceUnavailable, "SERVICE_UNAVAILABLE");
        (await shopper.SendAsync(HttpMethod.Get, "/shopper")).Refused(HttpStatusCode.ServiceUnavailable, "SERVICE_UNAVAILABLE");

        var lines = _logs.Everything();

        Assert.Contains(lines, line => line.Contains("/api/v1/shopper", StringComparison.Ordinal));
        Assert.All(lines, line => Assert.DoesNotContain(shopper.GuestId!, line, StringComparison.OrdinalIgnoreCase));
    }

    private static void AssertCookie(string cookie)
    {
        Assert.Matches(new Regex("^guest_id=[0-9a-f]{32}; "), cookie);
        var flags = cookie.Split("; ")[1..].Select(flag => flag.ToLowerInvariant()).ToList();
        Assert.Contains("max-age=2592000", flags);
        Assert.Contains("path=/api/v1", flags);
        Assert.Contains("secure", flags);
        Assert.Contains("httponly", flags);
        Assert.Contains("samesite=lax", flags);
        Assert.DoesNotContain(flags, flag => flag.StartsWith("domain", StringComparison.Ordinal));
    }

    private Task<AdminApi> StartAsync(string redis) => AdminApi.StartAsync(
        backing, redis, services => services.AddSingleton<ILogEventSink>(_logs), new()
        {
            ["Shopping:NewGuestsPer10Minutes"] = "3",
            ["ForwardedHeaders:TrustedNetworks:0"] = "10.50.0.0/16",
        });

    private async Task StartGuestsAsync(int count, string ip, string forwardedFor)
    {
        for (var guest = 0; guest < count; guest++)
        {
            (await new Shopper(_api, ip, forwardedFor).AddAsync(_variant)).Ok();
        }
    }

    private async Task<List<string>> GuestKeysAsync()
    {
        var redis = _api.Services.GetRequiredService<IConnectionMultiplexer>();
        List<string> keys = [];
        await foreach (var key in redis.GetServers()[0].KeysAsync(pattern: $"{Shopper.Key(_api, "guest:")}*"))
        {
            keys.Add(key.ToString());
        }

        return keys;
    }
}
