using System.Diagnostics;
using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Api.IntegrationTests.Admins;

public sealed class LoginTests(Backing backing) : IAsyncLifetime
{
    private const string Wrong = "Wrong-Password-1";

    private AdminApi _api = null!;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(backing);

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Correct_password_starts_a_session()
    {
        var id = await _api.AddOwnerAsync();
        var browser = _api.NewBrowser();

        var answer = await browser.LoginAsync("  OWNER@Example.com ");

        Assert.Equal(HttpStatusCode.OK, answer.Status);
        Assert.Equal("SignedIn", answer.Text("step"));
        Assert.Equal("900", answer.Text("expiresIn"));
        Assert.Equal("Owner", answer.Json.GetProperty("admin").GetProperty("role").GetString());
        var me = (await browser.GetAsync("/auth/me")).Ok();
        Assert.Equal(AdminApi.OwnerEmail, me.Text("email"));

        var entry = Assert.Single(await _api.AuditAsync(AuditActions.SignedIn));
        Assert.Equal((id, AuditCategory.SignIn, browser.Ip), (entry.AdminUserId, entry.Category, entry.Ip));
        Assert.Equal(_api.Clock.UtcNow, (await _api.FindAdminAsync(AdminApi.OwnerEmail)).LastLoginAt);
    }

    [Fact]
    public async Task Cookies_are_out_of_reach_of_scripts_and_other_sites()
    {
        await _api.AddOwnerAsync();
        var browser = _api.NewBrowser();

        var answer = await browser.LoginAsync(AdminApi.OwnerEmail);

        var refresh = Assert.Single(answer.SetCookies, cookie => cookie.StartsWith(Browser.RefreshCookie, StringComparison.Ordinal));
        var marker = Assert.Single(answer.SetCookies, cookie => cookie.StartsWith(Browser.MarkerCookie, StringComparison.Ordinal));
        Assert.Contains("path=/api/v1/admin/auth", refresh);
        Assert.Contains("path=/;", marker);
        Assert.StartsWith($"{Browser.MarkerCookie}=1;", marker);
        Assert.All([refresh, marker], cookie =>
        {
            Assert.Contains("httponly", cookie);
            Assert.Contains("secure", cookie);
            Assert.Contains("samesite=lax", cookie);
            Assert.Contains("expires=Tue, 22 Dec 2026", cookie);
        });
        Assert.DoesNotContain(browser.Cookies[Browser.RefreshCookie], answer.Body);
    }

    [Fact]
    public async Task Every_refusal_looks_the_same()
    {
        await _api.AddOwnerAsync();
        await _api.AddAdminAsync("gone@example.com", AdminRole.Manager);
        await _api.SaveAsync(async db =>
        {
            db.AdminUsers.Single(admin => admin.Email == "gone@example.com").SetActive(false);
            return await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        });
        var browser = _api.NewBrowser();

        Answer[] answers =
        [
            await browser.LoginAsync(AdminApi.OwnerEmail, Wrong),
            await browser.LoginAsync("nobody@example.com", Wrong),
            await browser.LoginAsync("gone@example.com"),
        ];

        Assert.All(answers, answer =>
        {
            answer.Refused(HttpStatusCode.Unauthorized, "AUTH_INVALID_CREDENTIALS");
            Assert.Equal(answers[0].Text("detail"), answer.Text("detail"));
            Assert.Empty(answer.SetCookies);
        });
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Sixth_try_is_locked_for_known_and_unknown_emails(bool known)
    {
        var email = await LockAsync(known);

        // The right password does not help either.
        (await _api.NewBrowser().LoginAsync(email)).Refused(HttpStatusCode.TooManyRequests, "AUTH_LOCKED");
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Lockout_says_when_it_ends_and_the_end_never_moves(bool known)
    {
        // 08:30:00.4, so the end is rounded up: never a moment at which she is still refused.
        _api.Clock.Advance(TimeSpan.FromMilliseconds(400));
        var email = await LockAsync(known);

        (await _api.NewBrowser().LoginAsync(email, Wrong)).Locked("2026-12-15T08:45:01Z");
        _api.Clock.Advance(TimeSpan.FromMinutes(14.5));
        (await _api.NewBrowser().LoginAsync(email, Wrong)).Locked("2026-12-15T08:45:01Z");

        _api.Clock.UtcNow = new DateTime(2026, 12, 15, 8, 45, 1, DateTimeKind.Utc);
        (await _api.NewBrowser().LoginAsync(email, Wrong)).Refused(HttpStatusCode.Unauthorized, "AUTH_INVALID_CREDENTIALS");
    }

    [Fact]
    public async Task Lockout_ends_after_15_minutes_and_is_recorded_once()
    {
        var id = await _api.AddOwnerAsync();
        for (var attempt = 0; attempt < AdminUser.MaxFailedAttempts; attempt++)
        {
            await _api.NewBrowser().LoginAsync(AdminApi.OwnerEmail, Wrong);
        }

        _api.Clock.Advance(AdminUser.LockoutTime - TimeSpan.FromSeconds(1));
        (await _api.NewBrowser().LoginAsync(AdminApi.OwnerEmail)).Refused(HttpStatusCode.TooManyRequests, "AUTH_LOCKED");
        _api.Clock.Advance(TimeSpan.FromSeconds(1));
        await _api.SignInAsync(AdminApi.OwnerEmail);

        Assert.Equal(id, Assert.Single(await _api.AuditAsync(AuditActions.LockedOut)).AdminUserId);
        Assert.Equal(6, (await _api.AuditAsync(AuditActions.SignInFailed)).Count);
    }

    [Fact]
    public async Task Simultaneous_wrong_passwords_are_all_counted()
    {
        await _api.AddOwnerAsync();

        await Task.WhenAll(Enumerable.Range(0, AdminUser.MaxFailedAttempts)
            .Select(_ => _api.NewBrowser().LoginAsync(AdminApi.OwnerEmail, Wrong)));

        (await _api.NewBrowser().LoginAsync(AdminApi.OwnerEmail)).Refused(HttpStatusCode.TooManyRequests, "AUTH_LOCKED");
    }

    [Fact]
    public async Task Failed_attempts_survive_the_failed_request_and_a_sign_in_clears_them()
    {
        await _api.AddOwnerAsync();

        await _api.NewBrowser().LoginAsync(AdminApi.OwnerEmail, Wrong);
        Assert.Equal(1, (await _api.FindAdminAsync(AdminApi.OwnerEmail)).FailedAttempts);

        await _api.SignInAsync(AdminApi.OwnerEmail);
        Assert.Equal(0, (await _api.FindAdminAsync(AdminApi.OwnerEmail)).FailedAttempts);
    }

    [Fact]
    public async Task One_address_gets_ten_tries_a_minute()
    {
        var browser = _api.NewBrowser();
        for (var attempt = 0; attempt < 10; attempt++)
        {
            var email = $"{Guid.NewGuid():N}@example.com";
            Assert.Equal(HttpStatusCode.Unauthorized, (await browser.LoginAsync(email, Wrong)).Status);
        }

        (await browser.LoginAsync("other@example.com", Wrong)).Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
        Assert.Equal(HttpStatusCode.Unauthorized, (await _api.NewBrowser().LoginAsync("other@example.com", Wrong)).Status);
    }

    [Fact]
    public async Task Unknown_email_is_recorded_without_what_was_typed()
    {
        await _api.NewBrowser("203.0.113.9").LoginAsync("typed-secret@example.com", "typed-password-1");

        var entry = Assert.Single(await _api.AuditAsync());
        Assert.Equal(AuditActions.SignInFailed, entry.Action);
        Assert.Equal("203.0.113.9", entry.Ip);
        Assert.Null(entry.AdminUserId);
        Assert.Null(entry.EntityId);
        Assert.Null(entry.ChangesJson);
    }

    [Theory]
    [InlineData("", AdminApi.Password)]
    [InlineData(AdminApi.OwnerEmail, "")]
    public async Task Empty_fields_are_refused_without_counting(string email, string password)
    {
        await _api.AddOwnerAsync();

        (await _api.NewBrowser().LoginAsync(email, password)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        Assert.Equal(0, (await _api.FindAdminAsync(AdminApi.OwnerEmail)).FailedAttempts);
    }

    [Fact]
    public async Task Signing_in_works_while_redis_is_down()
    {
        await using var api = await AdminApi.StartAsync(backing, Backing.DeadRedis);
        await api.AddOwnerAsync();

        await api.SignInAsync(AdminApi.OwnerEmail);
        var start = Stopwatch.GetTimestamp();
        (await api.NewBrowser().LoginAsync("nobody@example.com", Wrong))
            .Refused(HttpStatusCode.Unauthorized, "AUTH_INVALID_CREDENTIALS");

        // Waiting 5 seconds for Redis would tell that nobody has this email.
        Assert.InRange(Stopwatch.GetElapsedTime(start).TotalSeconds, 0, 4.5);
    }

    /// <summary>Wrong passwords until the next try is refused. Returns the email.</summary>
    private async Task<string> LockAsync(bool known)
    {
        await _api.AddOwnerAsync();

        // The count of an unknown email lives in Redis, which all tests share.
        var email = known ? AdminApi.OwnerEmail : $"{Guid.NewGuid():N}@example.com";
        for (var attempt = 0; attempt < AdminUser.MaxFailedAttempts; attempt++)
        {
            (await _api.NewBrowser().LoginAsync(email, Wrong)).Refused(HttpStatusCode.Unauthorized, "AUTH_INVALID_CREDENTIALS");
        }

        return email;
    }
}
