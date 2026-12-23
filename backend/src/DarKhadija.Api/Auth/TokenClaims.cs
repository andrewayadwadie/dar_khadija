using System.Globalization;
using System.Security.Claims;
using DarKhadija.Application.Abstractions.Auth;

namespace DarKhadija.Api.Auth;

/// <summary>
/// Reads who a token names. Admins and customers are numbered apart, so the audience is asked for each time:
/// customer 1 must never be taken for admin 1.
/// </summary>
internal static class TokenClaims
{
    public static int? UserIdFor(this ClaimsPrincipal user, string audience) =>
        user.HasClaim(AdminTokens.AudienceClaim, audience)
        && int.TryParse(user.FindFirstValue(AdminTokens.AdminIdClaim), CultureInfo.InvariantCulture, out var id) ? id : null;

    public static Guid? SessionIdFor(this ClaimsPrincipal user, string audience) =>
        user.HasClaim(AdminTokens.AudienceClaim, audience)
        && Guid.TryParse(user.FindFirstValue(AdminTokens.SessionIdClaim), out var id) ? id : null;
}
