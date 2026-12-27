using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace DarKhadija.Api.Middleware;

/// <summary>
/// Reports of the websites (016 FR-006): 20 an hour from one browser, because anybody can send some. The websites' own
/// servers, which know the shared secret, may send more, for all visitors together.
/// </summary>
internal static class ProblemRateLimit
{
    public const string Policy = "problems";

    private const int PerBrowser = 20;

    private const int PerServer = 600;

    public static void AddProblemPolicies(this RateLimiterOptions options) => options.AddPolicy(Policy, context =>
    {
        var isWebsite = ShopperAddress.IsWebsite(context);
        return RateLimitPartition.GetFixedWindowLimiter(
            isWebsite ? "website" : ShopperAddress.Of(context),
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = isWebsite ? PerServer : PerBrowser,
                Window = TimeSpan.FromHours(1),
            });
    });
}
