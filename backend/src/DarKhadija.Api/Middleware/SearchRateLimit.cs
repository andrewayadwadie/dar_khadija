using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace DarKhadija.Api.Middleware;

/// <summary>On a read that also lists without a text: only a call that looks for one counts towards the limit.</summary>
internal sealed class LimitedOnlyWithText;

/// <summary>Search limits per shopper (008 FR-010), told apart by <see cref="ShopperAddress"/>.</summary>
internal static class SearchRateLimit
{
    public const string Read = "search";

    public const string Log = "search-log";

    /// <summary>Raised only for browser tests, where every shopper has one address.</summary>
    private const string ReadSetting = "Search:ReadsPer10Seconds";

    private const string LogSetting = "Search:LogsPer10Seconds";

    private static readonly TimeSpan Window = TimeSpan.FromSeconds(10);

    public static void AddSearchPolicies(this RateLimiterOptions options)
    {
        options.AddPolicy(Read, context => IsPlainListing(context)
            ? RateLimitPartition.GetNoLimiter("plain-listing")
            : PerShopper(context, ReadSetting, 120));
        options.AddPolicy(Log, context => PerShopper(context, LogSetting, 30));
    }

    private static bool IsPlainListing(HttpContext context) =>
        context.GetEndpoint()?.Metadata.GetMetadata<LimitedOnlyWithText>() is not null &&
        string.IsNullOrWhiteSpace(context.Request.Query["q"]);

    private static RateLimitPartition<string> PerShopper(HttpContext context, string setting, int usual) =>
        RateLimitPartition.GetFixedWindowLimiter(
            ShopperAddress.Of(context),
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = context.RequestServices.GetRequiredService<IConfiguration>().GetValue(setting, usual),
                Window = Window,
            });
}
