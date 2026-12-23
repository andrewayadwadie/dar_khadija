using System.Security.Claims;
using System.Text.Encodings.Web;
using DarKhadija.Application.Abstractions.Auth;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>
/// Everyone is signed in with only these permissions. Every role of today may read and change orders, so no real
/// admin can show what happens without.
/// </summary>
internal sealed class OnlyPermissions(IOptionsMonitor<OnlyPermissions.Given> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<OnlyPermissions.Given>(options, logger, encoder)
{
    private const string Name = "only-permissions";

    public static void Use(IServiceCollection services, params string[] permissions) =>
        services.AddAuthentication(Name).AddScheme<Given, OnlyPermissions>(Name, given => given.Permissions = permissions);

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var claims = Options.Permissions.Select(permission => new Claim(Permissions.ClaimType, permission));
        var admin = new ClaimsPrincipal(new ClaimsIdentity(claims, Scheme.Name));
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(admin, Scheme.Name)));
    }

    internal sealed class Given : AuthenticationSchemeOptions
    {
        public IReadOnlyList<string> Permissions { get; set; } = [];
    }
}
