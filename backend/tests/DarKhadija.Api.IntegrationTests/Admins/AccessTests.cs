using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace DarKhadija.Api.IntegrationTests.Admins;

public sealed class AccessTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        await _api.AddOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task No_token_is_refused() =>
        (await _api.NewBrowser().GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");

    [Fact]
    public async Task Missing_permission_is_refused()
    {
        await _api.AddAdminAsync("manager@example.com", AdminRole.Manager);
        var manager = await _api.SignInAsync("manager@example.com");

        (await manager.GetAsync("/users")).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
    }

    /// <summary>Same key, same issuer, a real session: only one thing differs each time.</summary>
    [Theory]
    [InlineData(AdminTokens.Audience, AdminTokens.Issuer, true, true)]
    [InlineData("dk-storefront", AdminTokens.Issuer, true, false)] // A customer's token.
    [InlineData(AdminTokens.Audience, "somebody", true, false)]
    [InlineData(AdminTokens.Audience, AdminTokens.Issuer, false, false)]
    public async Task Only_a_token_made_for_the_dashboard_works(string audience, string issuer, bool rightKey, bool accepted)
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);
        var real = new JsonWebToken(browser.AccessToken);
        var key = rightKey
            ? Convert.FromBase64String(_api.Services.GetRequiredService<IConfiguration>()["Auth:SigningKey"]!)
            : new byte[32];
        browser.AccessToken = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Audience = audience,
            Issuer = issuer,
            NotBefore = _api.Clock.UtcNow,
            IssuedAt = _api.Clock.UtcNow,
            Expires = _api.Clock.UtcNow.AddMinutes(5),
            Claims = new Dictionary<string, object>
            {
                ["sub"] = real.Subject,
                ["sid"] = real.GetClaim("sid").Value,
            },
            SigningCredentials = new SigningCredentials(new SymmetricSecurityKey(key), SecurityAlgorithms.HmacSha256),
        });

        Assert.Equal(accepted ? HttpStatusCode.OK : HttpStatusCode.Unauthorized, (await browser.GetAsync("/auth/me")).Status);
    }

    [Fact]
    public async Task Deactivated_admin_is_refused_at_once_also_without_redis()
    {
        var parts = backing.Redis.Split(',')[0].Split(':');
        using var forwarder = new TcpForwarder($"{parts[0]},{parts[1]}");
        forwarder.Open();
        await using var api = await AdminApi.StartAsync(backing, $"127.0.0.1:{forwarder.Port},connectTimeout=500");
        var owner = await api.SignInAsOwnerAsync();
        var id = await api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        var staff = await api.SignInAsync("staff@example.com");
        forwarder.Close();
        (await staff.GetAsync("/auth/me")).Ok();

        (await owner.PatchAsync($"/users/{id}/active", new { isActive = false })).Ok();

        (await staff.GetAsync("/auth/me")).Refused(HttpStatusCode.Unauthorized, "UNAUTHORIZED");
        (await staff.RefreshAsync()).Refused(HttpStatusCode.Unauthorized, "AUTH_SESSION_ENDED");
    }

    [Fact]
    public async Task New_role_counts_from_the_next_request()
    {
        var owner = await _api.SignInAsync(AdminApi.OwnerEmail);
        var id = await _api.AddAdminAsync("second@example.com", AdminRole.Owner);
        var second = await _api.SignInAsync("second@example.com");
        (await second.GetAsync("/users")).Ok();

        (await owner.PutAsync($"/users/{id}", new { fullName = "Second", role = "OrdersStaff" })).Ok();

        (await second.GetAsync("/users")).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
    }

    [Fact]
    public async Task Answers_are_never_cached()
    {
        var browser = await _api.SignInAsync(AdminApi.OwnerEmail);

        var answer = await browser.GetAsync("/auth/me");

        Assert.Equal(HttpStatusCode.OK, answer.Status);
        Assert.Equal("no-store", answer.CacheControl);
    }
}
