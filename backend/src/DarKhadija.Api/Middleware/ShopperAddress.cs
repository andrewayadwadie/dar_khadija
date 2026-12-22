using System.Net;
using System.Security.Cryptography;
using System.Text;

namespace DarKhadija.Api.Middleware;

/// <summary>
/// The address limits count a shopper by. Pages drawn on the storefront's server ask for many shoppers from one
/// address, so the storefront names the shopper in a header, believed only with the secret both know.
/// </summary>
internal static class ShopperAddress
{
    public const string AddressHeader = "X-Dk-Shopper-Address";

    public const string SecretHeader = "X-Dk-Storefront-Secret";

    public static string Of(HttpContext context)
    {
        var address = IsStorefront(context) && IPAddress.TryParse(context.Request.Headers[AddressHeader].ToString(), out var named)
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
