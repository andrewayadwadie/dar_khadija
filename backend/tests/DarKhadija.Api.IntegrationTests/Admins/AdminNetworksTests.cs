using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Admins;

/// <summary>016 FR-008: from which networks the dashboard may be used. Nothing here needs the database.</summary>
public sealed class AdminNetworksTests
{
    private const string Signed = "/api/v1/admin/auth/me"; // 401 without a session: the call got through.

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("41.0.0.1")]
    [InlineData("2a02:9b0::1")]
    [InlineData(null)]
    public async Task Without_a_list_everybody_gets_through(string? address)
    {
        await using var none = Start();
        await using var empty = Start("", " "); // As in a file of settings that nobody has filled in yet.

        Assert.Equal((HttpStatusCode.Unauthorized, "UNAUTHORIZED"), await AskAsync(none, Signed, address));
        Assert.Equal((HttpStatusCode.Unauthorized, "UNAUTHORIZED"), await AskAsync(empty, Signed, address));
    }

    [Theory]
    [InlineData("41.0.0.1", true)]
    [InlineData("41.0.0.255", true)]
    [InlineData("::ffff:41.0.0.7", true)] // The same address, as a server with IPv6 sees it.
    [InlineData("196.1.2.3", true)]
    [InlineData("2a02:9b0:1:2::5", true)]
    [InlineData("41.0.1.1", false)]
    [InlineData("::ffff:41.0.1.1", false)]
    [InlineData("196.1.2.4", false)]
    [InlineData("2a02:9b0:1:3::5", false)]
    [InlineData("127.0.0.1", false)]
    [InlineData(null, false)] // Nobody can say where it comes from.
    public async Task With_a_list_only_its_networks_get_through(string? address, bool allowed)
    {
        await using var api = Start("41.0.0.0/24", "", "196.1.2.3/32", "2a02:9b0:1:2::/64");

        Assert.Equal(
            allowed ? (HttpStatusCode.Unauthorized, "UNAUTHORIZED") : (HttpStatusCode.Forbidden, "ADDRESS_NOT_ALLOWED"),
            await AskAsync(api, Signed, address));
    }

    /// <summary>Also signing in, and an address that does not exist, so nobody learns what is there.</summary>
    [Theory]
    [InlineData("GET", "/api/v1/admin")]
    [InlineData("GET", "/api/v1/admin/nowhere")]
    [InlineData("GET", "/API/V1/Admin/orders/counts")]
    [InlineData("POST", "/api/v1/admin/auth/login")]
    [InlineData("POST", "/api/v1/admin/auth/refresh")]
    public async Task Everything_of_the_admins_is_closed_to_others(string method, string path)
    {
        await using var api = Start("41.0.0.0/24");

        Assert.Equal((HttpStatusCode.Forbidden, "ADDRESS_NOT_ALLOWED"), await AskAsync(api, path, "41.0.1.1", method: method));
    }

    [Theory]
    [InlineData("/api/v1/ping", HttpStatusCode.OK)]
    [InlineData("/api/v1/administrators", HttpStatusCode.NotFound)] // Begins alike, but is not theirs.
    [InlineData("/api/v1/categories", HttpStatusCode.ServiceUnavailable)]
    [InlineData("/health", HttpStatusCode.ServiceUnavailable)]
    public async Task Shoppers_are_not_touched(string path, HttpStatusCode status)
    {
        await using var api = Start("41.0.0.0/24");

        Assert.Equal(status, (await AskAsync(api, path, "41.0.1.1")).Status);
    }

    /// <summary>Behind a proxy that is known, the caller counts; from anybody else the header is only a claim.</summary>
    [Theory]
    [InlineData("10.50.0.2", "41.0.0.1", true)]
    [InlineData("10.50.0.2", "41.0.1.1", false)]
    [InlineData("10.50.0.2", "41.0.0.1, 41.0.1.1", false)] // The first one is what she wrote herself.
    [InlineData("41.0.1.1", "41.0.0.1", false)]
    public async Task Behind_the_proxy_the_address_of_the_caller_counts(string sender, string forwardedFor, bool allowed)
    {
        await using var api = Start(["41.0.0.0/24"], new() { ["ForwardedHeaders:TrustedNetworks:0"] = "10.50.0.0/16" });

        Assert.Equal(
            allowed ? HttpStatusCode.Unauthorized : HttpStatusCode.Forbidden,
            (await AskAsync(api, Signed, sender, forwardedFor)).Status);
    }

    /// <summary>Half a list would lock somebody out, or let everybody in.</summary>
    [Theory]
    [InlineData("41.0.0.1")]
    [InlineData("41.5/16")]
    [InlineData("41.0.0.7/24")]
    [InlineData("2a02:9b0::7/64")]
    [InlineData("41.0.0.0/33")]
    [InlineData("the shop")]
    public async Task A_wrong_entry_stops_the_start(string entry)
    {
        await using var api = Start("41.0.0.0/24", entry);

        var failure = Assert.Throws<InvalidOperationException>(() => api.Server);

        Assert.Contains("Admin:AllowedNetworks", failure.Message, StringComparison.Ordinal);
    }

    private static ApiFactory Start(params string[] networks) => Start(networks, []);

    private static ApiFactory Start(string[] networks, Dictionary<string, string> settings)
    {
        foreach (var (index, network) in networks.Index())
        {
            settings[$"Admin:AllowedNetworks:{index}"] = network;
        }

        return new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
        {
            EnvironmentName = Environments.Production,
            Settings = settings,
            TestServices = services => services.AddSingleton<IStartupFilter, CallerAddress>(),
        };
    }

    private static async Task<(HttpStatusCode Status, string? Code)> AskAsync(
        ApiFactory api, string path, string? address, string? forwardedFor = null, string method = "GET")
    {
        using var client = api.CreateClient();
        using var request = new HttpRequestMessage(new HttpMethod(method), new Uri(path, UriKind.Relative));
        if (address is not null)
        {
            request.Headers.Add(Browser.AddressHeader, address);
        }

        if (forwardedFor is not null)
        {
            request.Headers.Add("X-Forwarded-For", forwardedFor);
        }

        using var response = await client.SendAsync(request, Token);
        var text = await response.Content.ReadAsStringAsync(Token);
        return (response.StatusCode, text.StartsWith('{') && JsonElement.Parse(text).TryGetProperty("code", out var code)
            ? code.GetString()
            : null);
    }
}
