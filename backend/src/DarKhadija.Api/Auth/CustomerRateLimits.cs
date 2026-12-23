using System.Threading.RateLimiting;
using DarKhadija.Api.Middleware;
using Microsoft.AspNetCore.RateLimiting;

namespace DarKhadija.Api.Auth;

/// <summary>
/// How often one address may try a code or register. Generous, because phones on a mobile network share addresses and
/// the tries per code already bound guessing. How many codes it may ask for is counted in Redis (IOtpLimits).
/// </summary>
internal static class CustomerRateLimits
{
    public const string Verify = "customer-verify";

    private const int AttemptsPer10Minutes = 100;

    public static void AddCustomerPolicies(this RateLimiterOptions options) =>
        options.AddPolicy(Verify, context => RateLimitPartition.GetFixedWindowLimiter(
            ShopperAddress.Of(context),
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = context.RequestServices.GetRequiredService<IConfiguration>()
                    .GetValue("Otp:AttemptsPer10Minutes", AttemptsPer10Minutes),
                Window = TimeSpan.FromMinutes(10),
            }));
}
