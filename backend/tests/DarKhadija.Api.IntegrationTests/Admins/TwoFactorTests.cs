using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Api.IntegrationTests.Admins;

public sealed class TwoFactorTests(Backing backing) : IAsyncLifetime
{
    private const string StaffEmail = "staff@example.com";

    private AdminApi _api = null!;
    private Browser _owner = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Setup_shows_a_key_and_changes_nothing_until_confirmed()
    {
        var setup = (await _owner.PostAsync("/auth/2fa/setup", new { })).Ok();

        Assert.StartsWith("otpauth://totp/", setup.Text("otpAuthUri"));
        Assert.Contains($"secret={setup.Text("key")}", setup.Text("otpAuthUri"));
        Assert.StartsWith("data:image/png;base64,", setup.Text("qrImage"));
        await _api.SignInAsync(AdminApi.OwnerEmail);

        var app = new Authenticator(setup.Text("key")!, _api.Clock);
        (await _owner.PostAsync("/auth/2fa/confirm", new { code = app.WrongCode() }))
            .Refused(HttpStatusCode.BadRequest, "AUTH_2FA_INVALID");
        (await _owner.PostAsync("/auth/2fa/confirm", new { code = app.Code() })).Ok();
        Assert.Equal("True", (await _owner.GetAsync("/auth/me")).Text("twoFactorEnabled"));
        (await _owner.PostAsync("/auth/2fa/setup", new { })).Refused(HttpStatusCode.Conflict, "TWO_FACTOR_ALREADY_ON");
    }

    [Fact]
    public async Task Confirming_before_setup_is_refused() =>
        (await _owner.PostAsync("/auth/2fa/confirm", new { code = "123456" }))
            .Refused(HttpStatusCode.Conflict, "TWO_FACTOR_NOT_STARTED");

    [Fact]
    public async Task Setup_needs_a_session_or_an_open_step() =>
        (await _api.NewBrowser().PostAsync("/auth/2fa/setup", new { }))
            .Refused(HttpStatusCode.Unauthorized, "AUTH_SESSION_ENDED");

    [Fact]
    public async Task Sign_in_asks_for_a_code_that_works_once()
    {
        var app = await _api.TurnOnTwoFactorAsync(_owner);
        var (browser, challenge) = await OpenCodeStepAsync();
        Assert.Empty(browser.Cookies);

        var answer = await browser.ContinueAsync("/auth/2fa", new { challengeToken = challenge, code = app.Code() });

        Assert.Equal("SignedIn", answer.Text("step"));
        (await browser.GetAsync("/auth/me")).Ok();
        var (again, second) = await OpenCodeStepAsync();
        (await again.PostAsync("/auth/2fa", new { challengeToken = second, code = app.Code() }))
            .Refused(HttpStatusCode.BadRequest, "AUTH_2FA_INVALID");
    }

    [Theory]
    [InlineData(-1, true)]
    [InlineData(1, true)]
    [InlineData(-3, false)]
    [InlineData(3, false)]
    public async Task Phone_clock_may_be_one_step_off(int steps, bool accepted)
    {
        var app = await _api.TurnOnTwoFactorAsync(_owner);
        _api.Clock.Advance(TimeSpan.FromMinutes(5));
        var (browser, challenge) = await OpenCodeStepAsync();

        var answer = await browser.PostAsync("/auth/2fa", new { challengeToken = challenge, code = app.Code(steps) });

        Assert.Equal(accepted ? HttpStatusCode.OK : HttpStatusCode.BadRequest, answer.Status);
    }

    [Fact]
    public async Task Each_recovery_code_works_once_however_it_is_typed()
    {
        var app = await _api.TurnOnTwoFactorAsync(_owner);
        Assert.Equal(10, app.RecoveryCodes.Distinct().Count());
#pragma warning disable CA1308 // Typed on a phone.
        var typed = app.RecoveryCodes[0].Replace("-", " ", StringComparison.Ordinal).ToLowerInvariant();
#pragma warning restore CA1308

        var (first, challenge) = await OpenCodeStepAsync();
        Assert.Equal("SignedIn",
            (await first.ContinueAsync("/auth/2fa", new { challengeToken = challenge, recoveryCode = typed })).Text("step"));

        var (second, next) = await OpenCodeStepAsync();
        (await second.PostAsync("/auth/2fa", new { challengeToken = next, recoveryCode = app.RecoveryCodes[0] }))
            .Refused(HttpStatusCode.BadRequest, "AUTH_2FA_INVALID");
        Assert.Single(await _api.AuditAsync(AuditActions.RecoveryCodeUsed));
    }

    [Fact]
    public async Task Wrong_codes_lock_the_account_across_open_steps()
    {
        var app = await _api.TurnOnTwoFactorAsync(_owner);
        string challenge = "";
        Browser browser = null!;
        for (var attempt = 0; attempt < AdminUser.MaxFailedAttempts; attempt++)
        {
            // A correct password in between does not start the count again.
            (browser, challenge) = await OpenCodeStepAsync();
            (await browser.PostAsync("/auth/2fa", new { challengeToken = challenge, code = app.WrongCode() }))
                .Refused(HttpStatusCode.BadRequest, "AUTH_2FA_INVALID");
        }

        (await browser.PostAsync("/auth/2fa", new { challengeToken = challenge, code = app.Code() }))
            .Locked("2026-12-15T08:45:30Z"); // Setting up took the first 30 seconds.
        (await _api.NewBrowser().LoginAsync(AdminApi.OwnerEmail)).Locked("2026-12-15T08:45:30Z");
    }

    [Fact]
    public async Task Signed_in_admin_is_told_when_the_lockout_ends()
    {
        var app = await _api.TurnOnTwoFactorAsync(_owner);
        for (var attempt = 0; attempt < AdminUser.MaxFailedAttempts; attempt++)
        {
            (await _owner.PostAsync("/auth/2fa/disable", new { code = app.WrongCode() }))
                .Refused(HttpStatusCode.BadRequest, "AUTH_2FA_INVALID");
        }

        _api.Clock.Advance(TimeSpan.FromMinutes(1));

        (await _owner.PostAsync("/auth/2fa/disable", new { code = app.Code() })).Locked("2026-12-15T08:45:30Z");
        (await _owner.PostAsync("/auth/2fa/recovery-codes", new { code = app.Code() })).Locked("2026-12-15T08:45:30Z");
        (await _owner.PutAsync(
            "/auth/password", new { currentPassword = AdminApi.Password, newPassword = "Chosen-By-Her-8" }))
            .Locked("2026-12-15T08:45:30Z");
    }

    [Fact]
    public async Task One_address_gets_ten_codes_a_minute()
    {
        var browser = _api.NewBrowser();
        for (var attempt = 0; attempt < 10; attempt++)
        {
            (await browser.PostAsync("/auth/2fa", new { challengeToken = "none", code = "123456" }))
                .Refused(HttpStatusCode.Unauthorized, "AUTH_CHALLENGE_EXPIRED");
        }

        (await browser.PostAsync("/auth/2fa", new { challengeToken = "none", code = "123456" }))
            .Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
    }

    [Fact]
    public async Task Temporary_password_comes_after_the_code()
    {
        var (staff, id) = await AddStaffAsync();
        var app = await _api.TurnOnTwoFactorAsync(staff);
        (await _owner.PostAsync($"/users/{id}/reset-password", new { temporaryPassword = "Temporary-Word-7" })).Ok();
        var browser = _api.NewBrowser();
        var login = await browser.LoginAsync(StaffEmail, "Temporary-Word-7");
        Assert.Equal("TwoFactorCode", login.Text("step"));

        var next = await browser.ContinueAsync(
            "/auth/2fa", new { challengeToken = login.Text("challengeToken"), code = app.Code() });
        Assert.Equal("NewPassword", next.Text("step"));
        Assert.Empty(browser.Cookies);

        var done = await browser.ContinueAsync(
            "/auth/password/first", new { challengeToken = next.Text("challengeToken"), newPassword = "Chosen-By-Her-8" });
        Assert.Equal("SignedIn", done.Text("step"));
    }

    [Fact]
    public async Task Turning_off_her_own_needs_a_code()
    {
        var app = await _api.TurnOnTwoFactorAsync(_owner);

        (await _owner.PostAsync("/auth/2fa/disable", new { })).Refused(HttpStatusCode.BadRequest, "AUTH_2FA_INVALID");
        (await _owner.PostAsync("/auth/2fa/disable", new { code = app.WrongCode() }))
            .Refused(HttpStatusCode.BadRequest, "AUTH_2FA_INVALID");
        var id = (await _api.FindAdminAsync(AdminApi.OwnerEmail)).Id;
        (await _owner.DeleteAsync($"/users/{id}/2fa")).Refused(HttpStatusCode.Conflict, "ADMIN_OWN_ACCOUNT");

        (await _owner.PostAsync("/auth/2fa/disable", new { code = app.Code() })).Ok();

        await _api.SignInAsync(AdminApi.OwnerEmail);
        var admin = await _api.FindAdminAsync(AdminApi.OwnerEmail);
        Assert.Null(admin.TwoFactorSecretProtected);
        Assert.Empty(admin.RecoveryCodeHashes);
    }

    [Fact]
    public async Task New_recovery_codes_replace_the_old_ones()
    {
        var app = await _api.TurnOnTwoFactorAsync(_owner);

        var fresh = (await _owner.PostAsync("/auth/2fa/recovery-codes", new { code = app.Code() })).Ok();

        Assert.Equal(10, fresh.Json.GetProperty("recoveryCodes").GetArrayLength());
        var (browser, challenge) = await OpenCodeStepAsync();
        (await browser.PostAsync("/auth/2fa", new { challengeToken = challenge, recoveryCode = app.RecoveryCodes[0] }))
            .Refused(HttpStatusCode.BadRequest, "AUTH_2FA_INVALID");
        Assert.Single(await _api.AuditAsync(AuditActions.RecoveryCodesReplaced));
    }

    [Fact]
    public async Task Profile_shows_since_when_and_how_many_codes_are_left()
    {
        await AssertProfileAsync("", "");

        var app = await _api.TurnOnTwoFactorAsync(_owner);
        await AssertProfileAsync("2026-12-15T08:30:00Z", "10");

        var (browser, challengeToken) = await OpenCodeStepAsync();
        var signIn = await browser.ContinueAsync("/auth/2fa", new { challengeToken, recoveryCode = app.RecoveryCodes[0] });
        Assert.Equal("9", signIn.Json.GetProperty("admin").GetProperty("recoveryCodesLeft").ToString());
        await AssertProfileAsync("2026-12-15T08:30:00Z", "9");

        (await _owner.PostAsync("/auth/2fa/recovery-codes", new { code = app.Code() })).Ok();
        await AssertProfileAsync("2026-12-15T08:30:00Z", "10");

        _api.Clock.Advance(TimeSpan.FromSeconds(30));
        (await _owner.PostAsync("/auth/2fa/disable", new { code = app.Code() })).Ok();
        await AssertProfileAsync("", "");
        await _api.AssertNoProfileDatesInAuditAsync();
    }

    [Fact]
    public async Task Rule_for_all_waits_for_the_next_sign_in()
    {
        var (staff, _) = await AddStaffAsync();
        (await _owner.PutAsync("/security-settings", new { requireTwoFactorForAdmins = true }))
            .Refused(HttpStatusCode.Conflict, "OWNER_TWO_FACTOR_NEEDED");
        var ownerApp = await _api.TurnOnTwoFactorAsync(_owner);
        (await _owner.PutAsync("/security-settings", new { requireTwoFactorForAdmins = true })).Ok();
        Assert.Equal("True", (await _owner.GetAsync("/security-settings")).Text("requireTwoFactorForAdmins"));

        // Her open session continues.
        (await staff.GetAsync("/auth/me")).Ok();
        (await staff.RefreshAsync()).Ok();

        var browser = _api.NewBrowser();
        var login = await browser.LoginAsync(StaffEmail);
        Assert.Equal("TwoFactorSetup", login.Text("step"));
        Assert.Empty(browser.Cookies);
        var challengeToken = login.Text("challengeToken");
        var setup = (await browser.PostAsync("/auth/2fa/setup", new { challengeToken })).Ok();
        var app = new Authenticator(setup.Text("key")!, _api.Clock);
        var confirmed = (await browser.PostAsync("/auth/2fa/confirm", new { challengeToken, code = app.Code() })).Ok();
        Assert.Equal(10, confirmed.Json.GetProperty("recoveryCodes").GetArrayLength());
        Assert.Equal("SignedIn", confirmed.Json.GetProperty("signIn").GetProperty("step").GetString());
        Assert.Contains(Browser.RefreshCookie, browser.Cookies.Keys);

        // Nobody can turn off her own while the rule holds.
        (await _owner.PostAsync("/auth/2fa/disable", new { code = ownerApp.Code() }))
            .Refused(HttpStatusCode.Conflict, "TWO_FACTOR_REQUIRED");
        (await _owner.PutAsync("/security-settings", new { requireTwoFactorForAdmins = false })).Ok();
        (await _owner.PostAsync("/auth/2fa/disable", new { code = ownerApp.Code() })).Ok();
    }

    [Fact]
    public async Task Owner_turns_off_another_admins()
    {
        var (staff, id) = await AddStaffAsync();
        (await _owner.DeleteAsync($"/users/{id}/2fa")).Refused(HttpStatusCode.Conflict, "TWO_FACTOR_NOT_STARTED");
        await _api.TurnOnTwoFactorAsync(staff);

        (await _owner.DeleteAsync($"/users/{id}/2fa")).Ok();

        (await staff.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        await _api.SignInAsync(StaffEmail);
        var entry = Assert.Single(await _api.AuditAsync(AuditActions.TwoFactorTurnedOff));
        Assert.Equal((await _api.FindAdminAsync(AdminApi.OwnerEmail)).Id, entry.AdminUserId);
        Assert.Equal($"{id}", entry.EntityId);
    }

    [Fact]
    public async Task Secrets_are_never_stored_or_recorded_as_they_are()
    {
        var setup = (await _owner.PostAsync("/auth/2fa/setup", new { })).Ok();
        var key = setup.Text("key")!;
        var code = new Authenticator(key, _api.Clock).Code();
        var confirmed = (await _owner.PostAsync("/auth/2fa/confirm", new { code })).Ok();

        var admin = await _api.FindAdminAsync(AdminApi.OwnerEmail);
        Assert.DoesNotContain(key, admin.TwoFactorSecretProtected);
        var raw = OtpNet.Base32Encoding.ToBytes(key);
        Assert.Equal(-1, Convert.FromBase64String(admin.TwoFactorSecretProtected!).AsSpan().IndexOf(raw));
        Assert.All(confirmed.Json.GetProperty("recoveryCodes").EnumerateArray(),
            recovery => Assert.DoesNotContain(recovery.GetString(), admin.RecoveryCodeHashes));
        Assert.Single(await _api.AuditAsync(AuditActions.TwoFactorTurnedOn));
        Assert.All(await _api.AuditAsync(), entry => Assert.DoesNotContain("twoFactor", entry.ChangesJson ?? ""));
    }

    [Fact]
    public async Task Open_step_is_unavailable_while_redis_is_down()
    {
        await using var api = await AdminApi.StartAsync(backing, Backing.DeadRedis);
        await api.AddAdminAsync(StaffEmail, AdminRole.Manager, mustChangePassword: true);

        (await api.NewBrowser().LoginAsync(StaffEmail)).Refused(HttpStatusCode.ServiceUnavailable, "SERVICE_UNAVAILABLE");
    }

    /// <summary>An empty text means null.</summary>
    private async Task AssertProfileAsync(string enabledAt, string codesLeft)
    {
        var me = (await _owner.GetAsync("/auth/me")).Ok();
        Assert.Equal((enabledAt, codesLeft), (me.Text("twoFactorEnabledAt"), me.Text("recoveryCodesLeft")));
    }

    private async Task<(Browser Browser, int Id)> AddStaffAsync()
    {
        var id = await _api.AddAdminAsync(StaffEmail, AdminRole.OrdersStaff);
        return (await _api.SignInAsync(StaffEmail), id);
    }

    private async Task<(Browser Browser, string Challenge)> OpenCodeStepAsync()
    {
        var browser = _api.NewBrowser();
        var answer = await browser.LoginAsync(AdminApi.OwnerEmail);
        Assert.Equal("TwoFactorCode", answer.Text("step"));
        return (browser, answer.Text("challengeToken")!);
    }
}
