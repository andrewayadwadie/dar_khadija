using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Admins;

/// <summary>016, US5 (FR-010): she sees where she is signed in and ends any one of her sessions.</summary>
public sealed class SessionListTests(Backing backing) : IAsyncLifetime
{
    private const string Email = "manager@example.com";

    private const string OnMac =
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";

    private AdminApi _api = null!;
    private Browser _browser = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        await _api.AddOwnerAsync();
        await _api.AddAdminAsync(Email, AdminRole.Manager);
        _browser = await _api.SignInAsync(Email);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Lists_only_hers_the_current_one_first_and_then_the_newest()
    {
        await _api.SignInAsync(AdminApi.OwnerEmail);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var second = await _api.SignInAsync(Email);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var third = await _api.SignInAsync(Email);

        Assert.Equal([_browser.Ip, third.Ip, second.Ip], Ips(await ListAsync(_browser)));
        var seenFromSecond = await ListAsync(second);

        Assert.Equal([second.Ip, third.Ip, _browser.Ip], Ips(seenFromSecond));
        Assert.Equal([true, false, false], seenFromSecond.Select(row => row.GetProperty("isCurrent").GetBoolean()));
    }

    [Fact]
    public async Task Names_the_browser_the_address_and_both_times()
    {
        var mac = await SignInAsync(OnMac);
        _api.Clock.Advance(TimeSpan.FromMinutes(14));
        (await mac.RefreshAsync()).Ok();
        _api.Clock.Advance(TimeSpan.FromMinutes(14));
        (await mac.RefreshAsync()).Ok();
        (await _browser.RefreshAsync()).Ok();

        var row = (await ListAsync(_browser))[1];

        Assert.Equal(("Safari", "macOS", mac.Ip), (Text(row, "browser"), Text(row, "system"), Text(row, "ip")));
        Assert.Equal(("2026-12-15T08:30:00Z", "2026-12-15T08:58:00Z"), (Text(row, "signedInAt"), Text(row, "lastActiveAt")));
    }

    [Fact]
    public async Task An_unknown_browser_is_listed_without_a_name()
    {
        var row = Assert.Single(await ListAsync(_browser));

        Assert.Equal((null, null, _browser.Ip), (Text(row, "browser"), Text(row, "system"), Text(row, "ip")));
    }

    [Fact]
    public async Task Two_tabs_that_renewed_together_are_one_session()
    {
        var tab = _api.NewBrowser(_browser.Ip);
        tab.Cookies[Browser.RefreshCookie] = _browser.Cookies[Browser.RefreshCookie];
        (await _browser.RefreshAsync()).Ok();
        (await tab.RefreshAsync()).Ok();

        Assert.Single(await ListAsync(_browser));
    }

    [Fact]
    public async Task Sessions_that_are_over_are_not_listed()
    {
        await _api.SignInAsync(Email); // Never used again, so it is over after 7 days.
        var signedOut = await _api.SignInAsync(Email);
        (await signedOut.PostAsync("/auth/logout")).Ok();
        Assert.Equal(2, (await ListAsync(_browser)).Count);

        _api.Clock.Advance(RefreshToken.IdleLifetime - TimeSpan.FromMinutes(1));
        (await _browser.RefreshAsync()).Ok();
        Assert.Equal(2, (await ListAsync(_browser)).Count);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));

        Assert.Single(await ListAsync(_browser));
    }

    [Fact]
    public async Task No_token_and_no_hash_is_in_the_answer()
    {
        var answer = (await _browser.GetAsync("/auth/sessions")).Ok();

        var hashes = await _api.WithDbAsync(db =>
            db.RefreshTokens.Select(token => token.TokenHash).ToListAsync(TestContext.Current.CancellationToken));
        Assert.All(
            [.. hashes, _browser.AccessToken!, _browser.Cookies[Browser.RefreshCookie]],
            secret => Assert.DoesNotContain(secret, answer.Body, StringComparison.OrdinalIgnoreCase));
        Assert.Equal(
            ["id", "browser", "system", "ip", "signedInAt", "lastActiveAt", "isCurrent"],
            answer.Json[0].EnumerateObject().Select(property => property.Name));
        Assert.Equal("no-store", answer.CacheControl);
    }

    [Fact]
    public async Task Ending_one_refuses_its_next_request_and_leaves_the_others()
    {
        var other = await _api.SignInAsync(Email);
        var third = await _api.SignInAsync(Email);

        Assert.Equal(HttpStatusCode.NoContent, (await EndAsync(_browser, await IdOfAsync(other))).Status);

        (await other.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        (await other.RefreshAsync()).Refused(HttpStatusCode.Unauthorized, "AUTH_SESSION_ENDED");
        (await third.GetAsync("/auth/me")).Ok();
        (await _browser.RefreshAsync()).Ok();
        Assert.Equal([_browser.Ip, third.Ip], Ips(await ListAsync(_browser)));

        var entry = Assert.Single(await _api.AuditAsync(AuditActions.SessionEnded));
        var her = await _api.FindAdminAsync(Email);
        Assert.Equal((her.Id, _browser.Ip, null), (entry.AdminUserId, entry.Ip, entry.ChangesJson));
    }

    [Fact]
    public async Task Ending_one_that_is_over_succeeds_quietly()
    {
        var signedOut = await _api.SignInAsync(Email);
        var unused = await _api.SignInAsync(Email);
        Guid[] ids = [await IdOfAsync(signedOut), await IdOfAsync(unused)];
        (await signedOut.PostAsync("/auth/logout")).Ok();
        _api.Clock.Advance(TimeSpan.FromDays(4));
        (await _browser.RefreshAsync()).Ok();
        _api.Clock.Advance(TimeSpan.FromDays(4));
        (await _browser.RefreshAsync()).Ok();

        foreach (var id in ids)
        {
            Assert.Equal(HttpStatusCode.NoContent, (await EndAsync(_browser, id)).Status);
        }

        Assert.Empty(await _api.AuditAsync(AuditActions.SessionEnded));
    }

    [Fact]
    public async Task Another_admins_session_is_answered_like_an_unknown_one()
    {
        var owner = await _api.SignInAsync(AdminApi.OwnerEmail);

        var hers = await EndAsync(_browser, await IdOfAsync(owner));
        var unknown = await EndAsync(_browser, Guid.NewGuid());

        hers.Refused(HttpStatusCode.NotFound, "SESSION_NOT_FOUND");
        unknown.Refused(HttpStatusCode.NotFound, "SESSION_NOT_FOUND");
        Assert.Equal(hers.Text("detail"), unknown.Text("detail"));
        (await owner.GetAsync("/auth/me")).Ok();
        Assert.Empty(await _api.AuditAsync(AuditActions.SessionEnded));
    }

    private static async Task<List<JsonElement>> ListAsync(Browser browser) =>
        [.. (await browser.GetAsync("/auth/sessions")).Ok().Json.EnumerateArray()];

    private static Task<Answer> EndAsync(Browser browser, Guid id) => browser.DeleteAsync($"/auth/sessions/{id}");

    private static async Task<Guid> IdOfAsync(Browser browser) => (await ListAsync(browser))[0].GetProperty("id").GetGuid();

    private static IEnumerable<string?> Ips(IEnumerable<JsonElement> rows) => rows.Select(row => Text(row, "ip"));

    private static string? Text(JsonElement row, string name) => row.GetProperty(name).GetString();

    private async Task<Browser> SignInAsync(string userAgent)
    {
        var browser = _api.NewBrowser();
        browser.UserAgent = userAgent;
        (await browser.LoginAsync(Email)).Ok();
        return browser;
    }
}
