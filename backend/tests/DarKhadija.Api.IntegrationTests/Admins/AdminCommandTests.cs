using System.Diagnostics;
using System.Net;
using DarKhadija.Api.Commands;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Api.IntegrationTests.Admins;

/// <summary>The commands for whoever can log in to the server.</summary>
public sealed class AdminCommandTests(Backing backing) : IAsyncLifetime
{
    private const string Temporary = "Temporary-Word-7";

    private AdminApi _api = null!;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(backing);

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Create_owner_works_once_and_never_shows_the_password()
    {
        var first = await RunAsync(["create-owner"], secret: AdminApi.Password, AdminApi.OwnerEmail, "خديجة");
        Assert.Equal(0, first.ExitCode);
        Assert.DoesNotContain(AdminApi.Password, first.Output);

        var second = await RunAsync(["create-owner"], secret: AdminApi.Password, "other@example.com", "Other");
        Assert.Equal(1, second.ExitCode);
        Assert.Contains("ADMIN_OWNER_EXISTS", second.Output);

        Assert.Equal(_api.Clock.UtcNow, (await _api.FindAdminAsync(AdminApi.OwnerEmail)).PasswordChangedAt);
        await _api.SignInAsync(AdminApi.OwnerEmail); // With no password change: she chose it herself.
        var entry = Assert.Single(await _api.AuditAsync(AuditActions.Created));
        Assert.Null(entry.AdminUserId);
        Assert.Null(entry.Ip);
    }

    [Theory]
    [InlineData("not-an-email", AdminApi.Password, "email")]
    [InlineData(AdminApi.OwnerEmail, "1234567890", "PASSWORD_TOO_COMMON")]
    public async Task Create_owner_says_what_is_wrong(string email, string password, string expected)
    {
        var result = await RunAsync(["create-owner"], password, email, "Owner");

        Assert.Equal(1, result.ExitCode);
        Assert.Contains(expected, result.Output);
        Assert.DoesNotContain(password, result.Output);
    }

    /// <summary>The real program: it must end by itself instead of serving.</summary>
    [Fact]
    public async Task Create_owner_does_not_start_the_web_server()
    {
        var start = new ProcessStartInfo("dotnet", [typeof(AdminCommands).Assembly.Location, "admin", "create-owner"])
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            WorkingDirectory = AppContext.BaseDirectory,
            Environment =
            {
                ["ASPNETCORE_ENVIRONMENT"] = "Production",
                ["ConnectionStrings__Database"] = _api.ConnectionString,
                ["ConnectionStrings__Redis"] = backing.Redis,
                ["Seed__OwnerEmail"] = AdminApi.OwnerEmail,
                ["Seed__OwnerName"] = "Owner",
                ["Seed__OwnerPassword"] = AdminApi.Password,
            },
        };
        using var process = Process.Start(start)!;
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        limit.CancelAfter(TimeSpan.FromMinutes(1));
        string output;
        try
        {
            var error = process.StandardError.ReadToEndAsync(limit.Token);
            output = await process.StandardOutput.ReadToEndAsync(limit.Token) + await error;
            await process.WaitForExitAsync(limit.Token);
        }
        finally
        {
            if (!process.HasExited)
            {
                process.Kill();
            }
        }

        Assert.True(process.ExitCode == 0, output);
        Assert.Contains("The Owner can sign in now.", output);
        Assert.DoesNotContain("listening", output, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(AdminApi.Password, output);
    }

    [Fact]
    public async Task Reset_password_lets_the_only_owner_back_in()
    {
        var owner = await _api.SignInAsOwnerAsync();
        var app = await _api.TurnOnTwoFactorAsync(owner);
        for (var attempt = 0; attempt < AdminUser.MaxFailedAttempts; attempt++)
        {
            await _api.NewBrowser().LoginAsync(AdminApi.OwnerEmail, "Wrong-Password-1");
        }

        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var result = await RunAsync(["reset-password", "--email", "OWNER@example.com"], Temporary);

        Assert.Equal(0, result.ExitCode);
        Assert.Equal(_api.Clock.UtcNow, (await _api.FindAdminAsync(AdminApi.OwnerEmail)).PasswordChangedAt);
        await _api.AssertNoProfileDatesInAuditAsync();
        Assert.DoesNotContain(Temporary, result.Output);
        (await owner.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        var entry = Assert.Single(await _api.AuditAsync(AuditActions.PasswordReset));
        Assert.Equal((null, null), (entry.AdminUserId, entry.ChangesJson));
        Assert.Equal($"{(await _api.FindAdminAsync(AdminApi.OwnerEmail)).Id}", entry.EntityId);

        // Two-factor sign-in stays on, and the password must be changed.
        var browser = _api.NewBrowser();
        var login = await browser.LoginAsync(AdminApi.OwnerEmail, Temporary);
        Assert.Equal("TwoFactorCode", login.Text("step"));
        var next = await browser.PostAsync(
            "/auth/2fa", new { challengeToken = login.Text("challengeToken"), code = app.Code() });
        Assert.Equal("NewPassword", next.Text("step"));
    }

    [Theory]
    [InlineData(AdminApi.OwnerEmail, "short", "PASSWORD_TOO_SHORT")]
    [InlineData("nobody@example.com", Temporary, "ADMIN_NOT_FOUND")]
    public async Task Reset_password_refuses(string email, string password, string expected)
    {
        var owner = await _api.SignInAsOwnerAsync();

        var result = await RunAsync(["reset-password", "--email", email], password);

        Assert.Equal(1, result.ExitCode);
        Assert.Contains(expected, result.Output);
        (await owner.GetAsync("/auth/me")).Ok();
    }

    [Fact]
    public async Task Disable_2fa_works_for_the_only_owner()
    {
        var owner = await _api.SignInAsOwnerAsync();
        await _api.TurnOnTwoFactorAsync(owner);

        Assert.Equal(0, (await RunAsync(["disable-2fa", "--email", AdminApi.OwnerEmail])).ExitCode);

        (await owner.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        await _api.SignInAsync(AdminApi.OwnerEmail);
        Assert.Null(Assert.Single(await _api.AuditAsync(AuditActions.TwoFactorTurnedOff)).AdminUserId);
        Assert.Contains("TWO_FACTOR_NOT_STARTED", (await RunAsync(["disable-2fa", "--email", AdminApi.OwnerEmail])).Output);
    }

    [Theory]
    [InlineData]
    [InlineData("reset-password")]
    [InlineData("reset-password", "--email", "a@example.com", "a-password-on-the-command-line")]
    public async Task Anything_else_shows_how_to_use_it(params string[] args)
    {
        var result = await RunAsync(args);

        Assert.Equal(2, result.ExitCode);
        Assert.Contains("admin create-owner", result.Output);
    }

    private async Task<(int ExitCode, string Output)> RunAsync(string[] args, string? secret = null, params string[] answers)
    {
        var waiting = new Queue<string>(answers);
        await using var output = new StringWriter();
        var console = new AdminConsole(_ => waiting.Dequeue(), _ => secret, output);
        var exitCode = await AdminCommands.RunAsync(_api.Services, args, console, TestContext.Current.CancellationToken);
        return (exitCode, output.ToString());
    }
}
