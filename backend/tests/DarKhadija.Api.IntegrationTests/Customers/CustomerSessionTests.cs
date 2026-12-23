using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Customers;
using DarKhadija.Infrastructure.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T029 (US2, FR-004): how long she stays signed in, and what ends it.</summary>
public sealed class CustomerSessionTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeOtpSender _messages = new();

    private AdminApi _api = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(
        backing, services: services => services.AddSingleton<IOtpSender>(_messages));

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_renewal_brings_new_cookies_and_no_content()
    {
        var shopper = await SignedInAsync();
        var before = new Dictionary<string, string>(shopper.SessionCookies);
        _api.Clock.Advance(TimeSpan.FromMinutes(15));
        (await ShopAsync(shopper)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");

        var renewed = await shopper.RenewAsync();

        Assert.Equal((HttpStatusCode.NoContent, "", "no-store"), (renewed.Status, renewed.Body, renewed.CacheControl));
        Assert.Equal(3, renewed.SetCookies.Count);
        Assert.NotEqual(before["dk_access"], shopper.SessionCookies["dk_access"]);
        Assert.NotEqual(before["dk_refresh"], shopper.SessionCookies["dk_refresh"]);
        await AssertSignedInAsync(shopper);
    }

    [Theory]
    [InlineData(10)] // Scenario 1.
    [InlineData(30, 10)] // Scenario 3: signed in 40 days ago, here 10 days ago.
    public async Task She_is_still_signed_in_after(params int[] daysBetweenVisits)
    {
        ArgumentNullException.ThrowIfNull(daysBetweenVisits);
        var shopper = await SignedInAsync();
        foreach (var days in daysBetweenVisits)
        {
            _api.Clock.Advance(TimeSpan.FromDays(days) - TimeSpan.FromSeconds(1));
            (await shopper.RenewAsync()).Ok();
        }

        await AssertSignedInAsync(shopper);
    }

    [Fact]
    public async Task She_is_a_guest_again_31_days_after_her_last_visit()
    {
        var shopper = await SignedInAsync();
        _api.Clock.Advance(TimeSpan.FromDays(9));
        (await shopper.RenewAsync()).Ok();
        _api.Clock.Advance(TimeSpan.FromDays(31));

        await AssertEndedAsync(shopper);
    }

    [Fact]
    public async Task She_signs_in_again_after_a_year_however_often_she_visits()
    {
        var shopper = await SignedInAsync();
        for (var visit = 1; visit <= 14; visit++)
        {
            _api.Clock.Advance(TimeSpan.FromDays(26)); // 364 days in all.
            (await shopper.RenewAsync()).Ok();
        }

        await AssertSignedInAsync(shopper);
        _api.Clock.Advance(TimeSpan.FromDays(1));

        await AssertEndedAsync(shopper);
    }

    [Fact]
    public async Task Two_tabs_may_renew_at_the_same_moment()
    {
        var first = await SignedInAsync();
        var second = CopyOf(first);

        Assert.All(await Task.WhenAll(first.RenewAsync(), second.RenewAsync()), answer => answer.Ok());

        _api.Clock.Advance(TimeSpan.FromMinutes(20));
        (await first.RenewAsync()).Ok();
        (await second.RenewAsync()).Ok();
    }

    [Fact]
    public async Task An_old_token_ends_the_session_on_that_device_only()
    {
        var other = await SignedInAsync();
        var shopper = await SignedInAsync();
        var thief = CopyOf(shopper);
        (await shopper.RenewAsync()).Ok();
        _api.Clock.Advance(SessionToken.ReplacementGrace);

        await AssertEndedAsync(thief);

        // It holds although the call was refused.
        (await ShopAsync(shopper)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        await AssertEndedAsync(shopper);
        await AssertSignedInAsync(other);
        Assert.Equal(1, await _api.WithDbAsync(db =>
            db.CustomerRefreshTokens.CountAsync(token => token.RevokeReason == RevokeReason.Reused, Token)));
    }

    [Fact]
    public async Task Logging_out_ends_the_session_at_once()
    {
        var other = await SignedInAsync();
        var shopper = await SignedInAsync();
        var copy = CopyOf(shopper);

        var answer = await shopper.LogOutAsync();

        Assert.Equal((HttpStatusCode.NoContent, "no-store"), (answer.Status, answer.CacheControl));
        AssertCleared(answer, shopper);
        (await ShopAsync(copy)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        await AssertEndedAsync(copy);
        await AssertSignedInAsync(other);

        // She goes on as a guest whom nobody knows.
        var guest = (await ShopAsync(shopper)).Ok();
        Assert.False(guest.Json.GetProperty("isCustomer").GetBoolean());
        Assert.Empty(Shopper.Cart(guest));
    }

    [Fact]
    public async Task Logging_out_works_with_an_old_token_and_without_a_session()
    {
        // Another site can send this without her cookies. The answer must not take them away.
        var elsewhere = await new Shopper(_api).LogOutAsync();
        Assert.Equal((HttpStatusCode.NoContent, 0), (elsewhere.Status, elsewhere.SetCookies.Count));
        var renewal = await new Shopper(_api).RenewAsync();
        renewal.Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        Assert.Empty(renewal.SetCookies);

        var stranger = new Shopper(_api) { SessionCookies = { ["dk_refresh"] = "unknown", ["dk_session"] = "1" } };
        AssertCleared(await stranger.LogOutAsync(), stranger);

        // Another tab renewed the session meanwhile.
        var shopper = await SignedInAsync();
        var tab = CopyOf(shopper);
        (await shopper.RenewAsync()).Ok();
        _api.Clock.Advance(TimeSpan.FromHours(1));
        AssertCleared(await tab.LogOutAsync(), tab);
        await AssertEndedAsync(shopper);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("unknown")]
    public async Task Nothing_is_renewed_without_a_known_token(string? token)
    {
        var shopper = new Shopper(_api) { SessionCookies = { ["dk_session"] = "1" } };
        if (token is not null)
        {
            shopper.SessionCookies["dk_refresh"] = token;
        }

        await AssertEndedAsync(shopper);
    }

    [Fact]
    public async Task A_blocked_customer_is_signed_out()
    {
        var shopper = await SignedInAsync();
        await _api.WithDbAsync(db =>
            db.Customers.ExecuteUpdateAsync(set => set.SetProperty(customer => customer.IsBlocked, true), Token));

        (await ShopAsync(shopper)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        await AssertEndedAsync(shopper);
    }

    [Fact]
    public async Task The_dashboard_and_the_shop_never_take_each_others_tokens()
    {
        var admin = await _api.SignInAsOwnerAsync(); // The first admin and the first customer share a number.
        var shopper = await SignedInAsync();
        var asCustomer = new Shopper(_api)
        {
            SessionCookies =
            {
                ["dk_access"] = admin.AccessToken!,
                ["dk_refresh"] = admin.Cookies[Browser.RefreshCookie],
                ["dk_session"] = "1",
            },
        };

        (await ShopAsync(asCustomer)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        await AssertEndedAsync(asCustomer);

        var asAdmin = _api.NewBrowser();
        asAdmin.AccessToken = shopper.SessionCookies["dk_access"];
        asAdmin.Cookies[Browser.RefreshCookie] = shopper.SessionCookies["dk_refresh"];
        (await asAdmin.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        (await asAdmin.RefreshAsync()).Refused(HttpStatusCode.Unauthorized, "AUTH_SESSION_ENDED");

        (await admin.GetAsync("/auth/me")).Ok();
        await AssertSignedInAsync(shopper);
    }

    [Fact]
    public async Task Ended_tokens_are_cleaned_up()
    {
        var gone = await SignedInAsync(); // Never comes back.
        var shopper = await SignedInAsync();
        for (var visit = 0; visit < 2; visit++)
        {
            _api.Clock.Advance(TimeSpan.FromDays(20));
            (await shopper.RenewAsync()).Ok();
        }

        await _api.Services.GetServices<IHostedService>().OfType<AuditCleanupService>().Single().CleanAsync(Token);

        // Of hers the replaced token of 20 days ago stays, so that its return would still end the session.
        var left = await _api.WithDbAsync(db => db.CustomerRefreshTokens.AsNoTracking().OrderBy(token => token.Id).ToListAsync(Token));
        Assert.Equal([RevokeReason.Replaced, null], left.Select(token => token.RevokeReason));
        await AssertSignedInAsync(shopper);
        await AssertEndedAsync(gone);
    }

    private async Task<Shopper> SignedInAsync()
    {
        var shopper = new Shopper(_api);
        await shopper.SignInAsync(_api, _messages);
        return shopper;
    }

    /// <summary>Another tab, or somebody who stole her cookies.</summary>
    private Shopper CopyOf(Shopper shopper)
    {
        var copy = new Shopper(_api);
        foreach (var (name, value) in shopper.SessionCookies)
        {
            copy.SessionCookies[name] = value;
        }

        return copy;
    }

    private static Task<Answer> ShopAsync(Shopper shopper) => shopper.SendAsync(HttpMethod.Get, "/shopper");

    private static async Task AssertSignedInAsync(Shopper shopper) =>
        Assert.Equal(JsonValueKind.True, (await ShopAsync(shopper)).Ok().Json.GetProperty("isCustomer").ValueKind);

    /// <summary>The renewal is refused, and what is left is a guest.</summary>
    private static async Task AssertEndedAsync(Shopper shopper)
    {
        var refused = await shopper.RenewAsync();
        refused.Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        AssertCleared(refused, shopper);
        Assert.Equal(JsonValueKind.False, (await ShopAsync(shopper)).Ok().Json.GetProperty("isCustomer").ValueKind);
    }

    private static void AssertCleared(Answer answer, Shopper? shopper = null)
    {
        foreach (var (name, path) in new[] { ("dk_access", "/api/v1"), ("dk_refresh", "/api/v1/auth"), ("dk_session", "/") })
        {
            Assert.Contains(answer.SetCookies, cookie => cookie.StartsWith(name + "=;", StringComparison.Ordinal)
                && cookie.Split("; ").Contains($"path={path}", StringComparer.OrdinalIgnoreCase));
        }

        Assert.Empty(shopper?.SessionCookies ?? []);
    }
}
