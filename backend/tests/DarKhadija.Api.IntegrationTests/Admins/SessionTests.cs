using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Admins;

public sealed class SessionTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        await _api.AddOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Renewal_replaces_the_cookie_and_keeps_her_working_past_15_minutes()
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);
        var first = browser.Cookies[Browser.RefreshCookie];
        _api.Clock.Advance(TimeSpan.FromMinutes(15));
        (await browser.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");

        (await browser.RefreshAsync()).Ok();

        Assert.NotEqual(first, browser.Cookies[Browser.RefreshCookie]);
        (await browser.GetAsync("/auth/me")).Ok();
    }

    [Fact]
    public async Task Only_hashes_are_stored()
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);

        var stored = await _api.WithDbAsync(db => db.RefreshTokens.SingleAsync(TestContext.Current.CancellationToken));

        Assert.NotEqual(browser.Cookies[Browser.RefreshCookie], stored.TokenHash);
        Assert.Equal(64, stored.TokenHash.Length);
        Assert.Equal(browser.Ip, stored.CreatedByIp);
        Assert.Equal("TestBrowser/1.0", stored.UserAgent);
    }

    [Fact]
    public async Task Old_token_ends_the_whole_session()
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);
        var thief = _api.NewBrowser();
        thief.Cookies[Browser.RefreshCookie] = browser.Cookies[Browser.RefreshCookie];
        await browser.RefreshAsync();
        _api.Clock.Advance(RefreshToken.ReplacementGrace);

        var refused = await thief.RefreshAsync();

        refused.Refused(HttpStatusCode.Unauthorized, "AUTH_TOKEN_REUSED");
        Assert.DoesNotContain(Browser.RefreshCookie, thief.Cookies.Keys);

        // It survived the failed request: the newest token and the access token are dead too.
        (await browser.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        (await browser.RefreshAsync()).Refused(HttpStatusCode.Unauthorized, "AUTH_SESSION_ENDED");
        Assert.Equal(AuditCategory.Security, Assert.Single(await _api.AuditAsync(AuditActions.SessionReused)).Category);
    }

    [Fact]
    public async Task Reuse_ends_only_that_session()
    {
        var other = await _api.SignInAsync(AdminApi.OwnerEmail);
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);
        var old = browser.Cookies[Browser.RefreshCookie];
        await browser.RefreshAsync();
        _api.Clock.Advance(RefreshToken.ReplacementGrace);
        browser.Cookies[Browser.RefreshCookie] = old;

        await browser.RefreshAsync();

        (await other.GetAsync("/auth/me")).Ok();
    }

    [Fact]
    public async Task Two_tabs_may_renew_at_the_same_moment()
    {
        var first = await _api.SignInAsync(AdminApi.OwnerEmail);
        var second = _api.NewBrowser();
        second.Cookies[Browser.RefreshCookie] = first.Cookies[Browser.RefreshCookie];

        var answers = await Task.WhenAll(first.RefreshAsync(), second.RefreshAsync());

        Assert.All(answers, answer => answer.Ok());
        _api.Clock.Advance(TimeSpan.FromMinutes(10));
        (await first.RefreshAsync()).Ok();
        (await second.RefreshAsync()).Ok();
    }

    [Fact]
    public async Task Works_every_day_for_30_days_and_no_longer()
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);
        for (var day = 1; day < 30; day++)
        {
            _api.Clock.Advance(TimeSpan.FromDays(1));
            (await browser.RefreshAsync()).Ok();
        }

        _api.Clock.Advance(TimeSpan.FromDays(1));

        var refused = await browser.RefreshAsync();
        refused.Refused(HttpStatusCode.Unauthorized, "AUTH_SESSION_ENDED");
        Assert.Empty(browser.Cookies);
    }

    /// <summary>SC-004: renewed every 15 minutes, as the dashboard does.</summary>
    [Fact]
    public async Task Is_never_signed_out_during_an_8_hour_day()
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);
        for (var quarter = 0; quarter < 8 * 4; quarter++)
        {
            _api.Clock.Advance(TimeSpan.FromMinutes(15));
            (await browser.RefreshAsync()).Ok();
            (await browser.GetAsync("/auth/me")).Ok();
        }
    }

    [Fact]
    public async Task Unused_for_7_days_is_over()
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);
        _api.Clock.Advance(RefreshToken.IdleLifetime);

        (await browser.RefreshAsync()).Refused(HttpStatusCode.Unauthorized, "AUTH_SESSION_ENDED");
    }

    [Fact]
    public async Task Signing_out_ends_this_session_at_once()
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);
        var other = await _api.SignInAsync(AdminApi.OwnerEmail);
        var token = browser.Cookies[Browser.RefreshCookie];

        (await browser.PostAsync("/auth/logout")).Ok();

        Assert.Empty(browser.Cookies);
        (await browser.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        browser.Cookies[Browser.RefreshCookie] = token;
        (await browser.RefreshAsync()).Refused(HttpStatusCode.Unauthorized, "AUTH_SESSION_ENDED");
        (await other.GetAsync("/auth/me")).Ok();
        Assert.Single(await _api.AuditAsync(AuditActions.SignedOut));
    }

    [Fact]
    public async Task Signing_out_works_after_the_access_token_expired_and_twice()
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);
        var token = browser.Cookies[Browser.RefreshCookie];
        _api.Clock.Advance(TimeSpan.FromHours(1));

        (await browser.PostAsync("/auth/logout")).Ok();
        browser.Cookies[Browser.RefreshCookie] = token;
        (await browser.PostAsync("/auth/logout")).Ok();

        Assert.Single(await _api.AuditAsync(AuditActions.SignedOut));
    }

    [Fact]
    public async Task Signing_out_everywhere_ends_every_session()
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);
        var other = await _api.SignInAsync(AdminApi.OwnerEmail);

        (await browser.PostAsync("/auth/logout-all")).Ok();

        foreach (var ended in new[] { browser, other })
        {
            (await ended.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        }

        (await other.RefreshAsync()).Refused(HttpStatusCode.Unauthorized, "AUTH_SESSION_ENDED");
        Assert.Single(await _api.AuditAsync(AuditActions.SignedOutEverywhere));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("made-up")]
    public async Task Missing_or_unknown_cookie_gets_nothing(string? cookie)
    {
        var browser = _api.NewBrowser();
        if (cookie is not null)
        {
            browser.Cookies[Browser.RefreshCookie] = cookie;
        }

        (await browser.RefreshAsync()).Refused(HttpStatusCode.Unauthorized, "AUTH_SESSION_ENDED");
    }
}
