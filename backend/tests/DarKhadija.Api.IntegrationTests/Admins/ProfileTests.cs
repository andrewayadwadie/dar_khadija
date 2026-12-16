using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Api.IntegrationTests.Admins;

public sealed class ProfileTests(Backing backing) : IAsyncLifetime
{
    private const string Email = "manager@example.com";

    private const string Next = "Another-Word-99";

    private AdminApi _api = null!;
    private Browser _browser = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        await _api.AddAdminAsync(Email, AdminRole.Manager);
        _browser = await _api.SignInAsync(Email);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Name_language_and_theme_follow_her_to_another_browser()
    {
        (await _browser.PutAsync("/auth/me", new { fullName = "منى", preferredLocale = "en", preferredTheme = "dark" })).Ok();

        var me = (await (await _api.SignInAsync(Email)).GetAsync("/auth/me")).Ok();
        Assert.Equal(("منى", "en", "dark"), (me.Text("fullName"), me.Text("preferredLocale"), me.Text("preferredTheme")));
        Assert.Single(await _api.AuditAsync(AuditActions.Updated));
    }

    [Theory]
    [InlineData("", "ar", "dark")]
    [InlineData("Mona", "fr", "dark")]
    [InlineData("Mona", "ar", "pink")]
    public async Task Other_values_are_refused(string fullName, string preferredLocale, string preferredTheme) =>
        (await _browser.PutAsync("/auth/me", new { fullName, preferredLocale, preferredTheme }))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

    [Fact]
    public async Task Role_and_email_stay()
    {
        await _browser.PutAsync("/auth/me", new { fullName = "Mona", role = "Owner", email = "other@example.com" });

        Assert.Equal(AdminRole.Manager, (await _api.FindAdminAsync(Email)).Role);
    }

    [Fact]
    public async Task New_password_ends_her_other_sessions_only()
    {
        var other = await _api.SignInAsync(Email);

        (await _browser.PutAsync("/auth/password", new { currentPassword = AdminApi.Password, newPassword = Next })).Ok();

        (await _browser.GetAsync("/auth/me")).Ok();
        (await _browser.RefreshAsync()).Ok();
        (await other.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        await _api.SignInAsync(Email, Next);
        Assert.Single(await _api.AuditAsync(AuditActions.PasswordChanged));
    }

    [Fact]
    public async Task Profile_shows_when_the_password_was_last_set()
    {
        Assert.Equal("2026-12-15T08:30:00Z", (await _browser.GetAsync("/auth/me")).Text("passwordChangedAt"));
        _api.Clock.Advance(TimeSpan.FromMinutes(5));

        await _browser.PutAsync("/auth/password", new { currentPassword = "Wrong-Password-1", newPassword = Next });
        Assert.Equal("2026-12-15T08:30:00Z", (await _browser.GetAsync("/auth/me")).Text("passwordChangedAt"));

        (await _browser.PutAsync("/auth/password", new { currentPassword = AdminApi.Password, newPassword = Next })).Ok();
        Assert.Equal("2026-12-15T08:35:00Z", (await _browser.GetAsync("/auth/me")).Text("passwordChangedAt"));
        await _api.AssertNoProfileDatesInAuditAsync();
    }

    [Theory]
    [InlineData("Wrong-Password-1", Next, "AUTH_PASSWORD_WRONG")]
    [InlineData(AdminApi.Password, "short", "PASSWORD_TOO_SHORT")]
    [InlineData(AdminApi.Password, AdminApi.Password, "PASSWORD_UNCHANGED")]
    public async Task Refused_password_changes_nothing(string currentPassword, string newPassword, string code)
    {
        (await _browser.PutAsync("/auth/password", new { currentPassword, newPassword }))
            .Refused(HttpStatusCode.BadRequest, code);

        await _api.SignInAsync(Email);
    }

    [Fact]
    public async Task Guessing_the_current_password_locks_the_account()
    {
        for (var attempt = 0; attempt < AdminUser.MaxFailedAttempts; attempt++)
        {
            await _browser.PutAsync("/auth/password", new { currentPassword = "Wrong-Password-1", newPassword = Next });
        }

        (await _browser.PutAsync("/auth/password", new { currentPassword = AdminApi.Password, newPassword = Next }))
            .Refused(HttpStatusCode.TooManyRequests, "AUTH_LOCKED");
    }
}
