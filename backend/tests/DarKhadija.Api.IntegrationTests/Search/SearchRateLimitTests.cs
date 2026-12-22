using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Api.Middleware;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Search;

/// <summary>T016: search limits count per shopper, also when the storefront's server asks for her (008 FR-010).</summary>
public sealed class SearchRateLimitTests : IAsyncLifetime
{
    private const string Secret = "shared-with-the-storefront";

    private const string StorefrontServer = "10.9.9.9";

    private WebApplication _app = null!;
    private HttpClient _client = null!;

    public ValueTask InitializeAsync() => StartAsync(new()
    {
        ["Storefront:RevalidationSecret"] = Secret,
        ["Search:ReadsPer10Seconds"] = "2",
        ["Search:LogsPer10Seconds"] = "1",
    });

    public async ValueTask DisposeAsync()
    {
        _client.Dispose();
        await _app.DisposeAsync();
    }

    [Fact]
    public async Task Each_shopper_behind_the_storefront_has_her_own_limit()
    {
        await AssertAllowedAsync(2, shopper: "41.0.0.1", secret: Secret);
        Assert.Equal(HttpStatusCode.TooManyRequests, await ReadAsync(shopper: "41.0.0.1", secret: Secret));

        await AssertAllowedAsync(2, shopper: "41.0.0.2", secret: Secret);
    }

    [Fact]
    public async Task A_shopper_shares_one_limit_between_her_browser_and_the_storefront()
    {
        await AssertAllowedAsync(1, shopper: "41.0.0.1", secret: Secret);
        Assert.Equal(HttpStatusCode.OK, await ReadAsync(from: "41.0.0.1"));

        Assert.Equal(HttpStatusCode.TooManyRequests, await ReadAsync(from: "::ffff:41.0.0.1")); // The same address, written for IPv6.
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("shared-with-the-storefronT")]
    [InlineData("shared")]
    public async Task Without_the_secret_the_address_header_is_ignored(string? secret)
    {
        await AssertAllowedAsync(1, shopper: "41.0.0.1", secret: secret);
        await AssertAllowedAsync(1, shopper: "41.0.0.2", secret: secret);

        Assert.Equal(HttpStatusCode.TooManyRequests, await ReadAsync(shopper: "41.0.0.3", secret: secret));
    }

    [Fact]
    public async Task An_empty_secret_in_the_settings_opens_nothing()
    {
        await DisposeAsync();
        await StartAsync(new() { ["Storefront:RevalidationSecret"] = "", ["Search:ReadsPer10Seconds"] = "1" });

        await AssertAllowedAsync(1, shopper: "41.0.0.1", secret: "");
        Assert.Equal(HttpStatusCode.TooManyRequests, await ReadAsync(shopper: "41.0.0.2", secret: ""));
    }

    [Fact]
    public async Task Text_that_is_not_an_address_counts_as_the_caller()
    {
        await AssertAllowedAsync(2, shopper: "not-an-address", secret: Secret);

        Assert.Equal(HttpStatusCode.TooManyRequests, await ReadAsync());
    }

    [Fact]
    public async Task Logging_has_its_own_limit_and_a_refusal_has_the_usual_shape()
    {
        Assert.Equal(HttpStatusCode.OK, (await SendAsync("/log")).StatusCode);

        using var refused = await SendAsync("/log");

        Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);
        Assert.InRange(refused.Headers.RetryAfter!.Delta!.Value.TotalSeconds, 1, 10);
        var problem = JsonSerializer.Deserialize<JsonElement>(await refused.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
        Assert.Equal("RATE_LIMITED", problem.GetProperty("code").GetString());
        await AssertAllowedAsync(2);
    }

    /// <summary>Only the limiter, on two addresses: no search route exists before the next phase.</summary>
    private async ValueTask StartAsync(Dictionary<string, string?> settings)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Configuration.AddInMemoryCollection(settings);
        builder.Services.AddRateLimiter(options =>
        {
            options.UseApiErrors();
            options.AddSearchPolicies();
        });

        _app = builder.Build();
        _app.Use((context, next) =>
        {
            context.Connection.RemoteIpAddress = IPAddress.Parse(context.Request.Headers[Browser.AddressHeader].ToString());
            return next(context);
        });
        _app.UseApiErrors();
        _app.UseRateLimiter();
        _app.MapGet("/read", () => "ok").RequireRateLimiting(SearchRateLimit.Read);
        _app.MapGet("/log", () => "ok").RequireRateLimiting(SearchRateLimit.Log);
        await _app.StartAsync(TestContext.Current.CancellationToken);
        _client = _app.GetTestClient();
    }

    private async Task AssertAllowedAsync(int times, string? shopper = null, string? secret = null)
    {
        for (var time = 0; time < times; time++)
        {
            Assert.Equal(HttpStatusCode.OK, await ReadAsync(StorefrontServer, shopper, secret));
        }
    }

    private async Task<HttpStatusCode> ReadAsync(string from = StorefrontServer, string? shopper = null, string? secret = null)
    {
        using var response = await SendAsync("/read", from, shopper, secret);
        return response.StatusCode;
    }

    private async Task<HttpResponseMessage> SendAsync(
        string path, string from = StorefrontServer, string? shopper = null, string? secret = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Add(Browser.AddressHeader, from);
        if (shopper is not null)
        {
            request.Headers.Add(SearchRateLimit.ShopperAddressHeader, shopper);
        }

        if (secret is not null)
        {
            request.Headers.Add(SearchRateLimit.SecretHeader, secret);
        }

        return await _client.SendAsync(request, TestContext.Current.CancellationToken);
    }
}
