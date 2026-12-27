using System.Net;
using System.Net.Sockets;
using DarKhadija.Domain.Common;

namespace DarKhadija.Api.Middleware;

/// <summary>
/// From where the calls of the dashboard are answered (016 FR-008): the networks of "Admin:AllowedNetworks", or
/// everywhere while the list is empty. Use it after the forwarded headers, which tell the address of the caller.
/// </summary>
internal static class AdminNetworks
{
    private const string Setting = "Admin:AllowedNetworks";

    private static readonly PathString Admins = "/api/v1/admin";

    private static readonly Error NotAllowed = new(
        "ADDRESS_NOT_ALLOWED", "The dashboard cannot be used from this network.", ErrorType.Forbidden);

    /// <exception cref="InvalidOperationException">An entry is not a network, so the API does not start.</exception>
    public static IApplicationBuilder UseAdminNetworks(this IApplicationBuilder app)
    {
        var allowed = Read(app.ApplicationServices.GetRequiredService<IConfiguration>());
        return allowed.Length == 0 ? app : app.Use((context, next) =>
            !context.Request.Path.StartsWithSegments(Admins) || Contains(allowed, context.Connection.RemoteIpAddress)
                ? next(context)
                : ApiErrors.WriteAsync(context, NotAllowed));
    }

    /// <summary>Entries that nobody has filled in are left out.</summary>
    private static IPNetwork[] Read(IConfiguration configuration) =>
        [.. (configuration.GetSection(Setting).Get<string[]>() ?? [])
            .Where(entry => !string.IsNullOrWhiteSpace(entry))
            .Select(entry => Parse(entry.Trim()) ?? throw new InvalidOperationException(
                $"{Setting} has an entry that is not a network. Write 41.0.0.0/24, or 41.0.0.1/32 for one address."))];

    /// <summary>
    /// Only what is written out in full. .NET also reads 41.5/16 (as 41.0.0.5) and 41.0.0.7/24 (as all of 41.0.0.0/24),
    /// and would let in others than the ones who were meant.
    /// </summary>
    private static IPNetwork? Parse(string entry)
    {
        var start = entry.Split('/')[0];
        return IPNetwork.TryParse(entry, out var network)
            && network.BaseAddress.Equals(IPAddress.Parse(start))
            && (network.BaseAddress.AddressFamily == AddressFamily.InterNetworkV6 || network.BaseAddress.ToString() == start)
                ? network
                : null;
    }

    private static bool Contains(IPNetwork[] networks, IPAddress? address)
    {
        // An IPv4 caller looks like ::ffff:41.0.0.1 to a server that listens on IPv6 too.
        var caller = address is { IsIPv4MappedToIPv6: true } ? address.MapToIPv4() : address;
        return caller is not null && Array.Exists(networks, network => network.Contains(caller));
    }
}
