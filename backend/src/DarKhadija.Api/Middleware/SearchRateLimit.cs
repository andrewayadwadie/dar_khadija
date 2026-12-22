using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace DarKhadija.Api.Middleware;

/// <summary>On a read that also lists without a text: only a call that looks for one counts towards the limit.</summary>
internal sealed class LimitedOnlyWithText;

/// <summary>
/// Search limits per shopper (008 FR-010). Pages drawn on the storefront's server ask for many shoppers from
/// one address, so the storefront names the shopper in a header, believed only with the secret both know.
/// </summary>
internal static class SearchRateLimit
{
    public const string Read = "search";

    public const string Log = "search-log";

    public const string ShopperAddressHeader = "X-Dk-Shopper-Address";

    public const string SecretHeader = "X-Dk-Storefront-Secret";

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
            ShopperAddress(context),
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = context.RequestServices.GetRequiredService<IConfiguration>().GetValue(setting, usual),
                Window = Window,
            });

    private static string ShopperAddress(HttpContext context)
    {
        var address = IsStorefront(context) && IPAddress.TryParse(context.Request.Headers[ShopperAddressHeader].ToString(), out var named)
            ? named
            : context.Connection.RemoteIpAddress;

        // One shopper may come as 41.0.0.1 through the storefront and as ::ffff:41.0.0.1 from her browser.
        return address switch
        {
            null => "unknown",
            { IsIPv4MappedToIPv6: true } => address.MapToIPv4().ToString(),
            _ => address.ToString(),
        };
    }

    private static bool IsStorefront(HttpContext context)
    {
        var secret = context.RequestServices.GetRequiredService<IConfiguration>()["Storefront:RevalidationSecret"];
        return !string.IsNullOrEmpty(secret) && CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(context.Request.Headers[SecretHeader].ToString()), Encoding.UTF8.GetBytes(secret));
    }
}
