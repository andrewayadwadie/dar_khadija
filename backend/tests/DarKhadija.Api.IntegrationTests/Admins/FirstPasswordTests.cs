using System.Net;
using System.Security.Cryptography;
using System.Text;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using Microsoft.Extensions.DependencyInjection;
using StackExchange.Redis;

namespace DarKhadija.Api.IntegrationTests.Admins;

/// <summary>FR-010.</summary>
public sealed class FirstPasswordTests(Backing backing) : IAsyncLifetime
{
    private const string Email = "new@example.com";

    private const string Chosen = "Chosen-By-Her-8";

    private AdminApi _api = null!;
    private Browser _browser = null!;
    private string _challenge = "";
    private int _id;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _id = await _api.AddAdminAsync(Email, AdminRole.Manager, mustChangePassword: true);
        _browser = _api.NewBrowser();
        var answer = await _browser.LoginAsync(Email);
        Assert.Equal("NewPassword", answer.Text("step"));
        _challenge = answer.Text("challengeToken")!;
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task There_is_no_session_before_the_change_and_one_after()
    {
        Assert.Empty(_browser.Cookies);
        Assert.Null(_browser.AccessToken);

        var answer = await ChangeAsync(Chosen);

        Assert.Equal("SignedIn", answer.Text("step"));
        (await _browser.GetAsync("/auth/me")).Ok();
        await _api.SignInAsync(Email, Chosen);
        Assert.Single(await _api.AuditAsync(AuditActions.PasswordChanged));
    }

    [Theory]
    [InlineData("short", "PASSWORD_TOO_SHORT")]
    [InlineData("1234567890", "PASSWORD_TOO_COMMON")]
    [InlineData(AdminApi.Password, "PASSWORD_UNCHANGED")]
    public async Task Refused_password_can_be_corrected(string password, string code)
    {
        (await ChangeAsync(password)).Refused(HttpStatusCode.BadRequest, code);

        Assert.Equal("SignedIn", (await ChangeAsync(Chosen)).Text("step"));
    }

    [Fact]
    public async Task Works_once()
    {
        (await ChangeAsync(Chosen)).Ok();

        (await ChangeAsync("Another-Word-99")).Refused(HttpStatusCode.Unauthorized, "AUTH_CHALLENGE_EXPIRED");
    }

    [Fact]
    public async Task Expires_after_5_minutes()
    {
        var redis = _api.Services.GetRequiredService<IConnectionMultiplexer>().GetDatabase();
        var key = $"dk:sign-in-step:{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(_challenge)))}";
        Assert.InRange((await redis.KeyTimeToLiveAsync(key))!.Value, TimeSpan.FromMinutes(4), TimeSpan.FromMinutes(5));

        await redis.KeyDeleteAsync(key); // Instead of waiting.

        (await ChangeAsync(Chosen)).Refused(HttpStatusCode.Unauthorized, "AUTH_CHALLENGE_EXPIRED");
    }

    [Fact]
    public async Task Refused_after_a_deactivation()
    {
        var owner = await _api.SignInAsOwnerAsync();
        (await owner.PatchAsync($"/users/{_id}/active", new { isActive = false })).Ok();

        (await ChangeAsync(Chosen)).Refused(HttpStatusCode.Unauthorized, "AUTH_CHALLENGE_EXPIRED");
    }

    [Fact]
    public async Task Refused_after_another_reset()
    {
        var owner = await _api.SignInAsOwnerAsync();
        (await owner.PostAsync($"/users/{_id}/reset-password", new { temporaryPassword = "Temporary-Word-7" })).Ok();

        (await ChangeAsync(Chosen)).Refused(HttpStatusCode.Unauthorized, "AUTH_CHALLENGE_EXPIRED");
    }

    [Fact]
    public async Task Opens_no_other_step()
    {
        (await _browser.PostAsync("/auth/2fa", new { challengeToken = _challenge, code = "123456" }))
            .Refused(HttpStatusCode.Unauthorized, "AUTH_CHALLENGE_EXPIRED");
        (await _browser.PostAsync("/auth/2fa/setup", new { challengeToken = _challenge }))
            .Refused(HttpStatusCode.Unauthorized, "AUTH_CHALLENGE_EXPIRED");
    }

    private Task<Answer> ChangeAsync(string newPassword) =>
        _browser.ContinueAsync("/auth/password/first", new { challengeToken = _challenge, newPassword });
}
