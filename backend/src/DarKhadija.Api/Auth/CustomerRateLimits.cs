using System.Threading.RateLimiting;
using DarKhadija.Api.Middleware;
using Microsoft.AspNetCore.RateLimiting;

namespace DarKhadija.Api.Auth;

/// <summary>
/// How often one address may try a code or register, and how often it may place an order. Generous, because phones on a
/// mobile network share addresses. What bounds one customer is elsewhere: the tries per code, and the open orders the
/// Owner allows. How many codes an address may ask for is counted in Redis (IOtpLimits).
/// </summary>
internal static class CustomerRateLimits
{
    public const string Verify = "customer-verify";

    public const string PlaceOrder = "place-order";

    private const int AttemptsPer10Minutes = 100;

    public static void AddCustomerPolicies(this RateLimiterOptions options)
    {
        options.AddPolicy(Verify, context => PerAddress(context, "Otp:AttemptsPer10Minutes"));
        options.AddPolicy(PlaceOrder, context => PerAddress(context, "Checkout:AttemptsPer10Minutes"));
    }

    private static RateLimitPartition<string> PerAddress(HttpContext context, string setting) =>
        RateLimitPartition.GetFixedWindowLimiter(
            ShopperAddress.Of(context),
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = context.RequestServices.GetRequiredService<IConfiguration>().GetValue(setting, AttemptsPer10Minutes),
                Window = TimeSpan.FromMinutes(10),
            });
}
