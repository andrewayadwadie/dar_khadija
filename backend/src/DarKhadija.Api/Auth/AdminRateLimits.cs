using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace DarKhadija.Api.Auth;

/// <summary>
/// Limits per address for calls that try a password or a code. Guessing for one account is stopped earlier,
/// by the lockout.
/// </summary>
internal static class AdminRateLimits
{
    public const string Login = "admin-login";

    public const string TwoFactor = "admin-2fa";

    /// <summary>Raised only for browser tests, where every sign-in comes from one address.</summary>
    private const string Setting = "Auth:AttemptsPerMinute";

    private const int DefaultPerMinute = 10;

    public static void AddAdminPolicies(this RateLimiterOptions options)
    {
        options.AddPolicy(Login, PerAddress);
        options.AddPolicy(TwoFactor, PerAddress);
    }

    private static RateLimitPartition<string> PerAddress(HttpContext context) => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = context.RequestServices.GetRequiredService<IConfiguration>().GetValue(Setting, DefaultPerMinute),
            Window = TimeSpan.FromMinutes(1),
        });
}
