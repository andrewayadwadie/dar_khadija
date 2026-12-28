using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests;

/// <summary>016 FR-008: what every answer of the API tells the browser. Nothing here needs the database.</summary>
public sealed class SecurityHeadersTests
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("/api/v1/ping", 200)]
    [InlineData("/api/v1/nowhere", 404)]
    [InlineData("/api/v1/admin/auth/me", 401)]
    [InlineData("/api/v1/categories", 503)] // The error handler clears the headers of an answer that failed.
    [InlineData("/health", 503)]
    public async Task Every_answer_has_them(string path, int status)
    {
        await using var api = Start(Environments.Production);
        using var client = api.CreateClient();

        using var response = await client.GetAsync(new Uri(path, UriKind.Relative), Token);

        Assert.Equal((HttpStatusCode)status, response.StatusCode);
        Assert.Equal("default-src 'none'; frame-ancestors 'none'", Header(response, "Content-Security-Policy"));
        AssertOthers(response);
    }

    /// <summary>It is a page with scripts, and exists only in development.</summary>
    [Fact]
    public async Task The_api_reference_may_run_its_scripts()
    {
        await using var api = Start(Environments.Development);
        using var client = api.CreateClient();

        using var response = await client.GetAsync(new Uri("/scalar", UriKind.Relative), Token);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False(response.Headers.Contains("Content-Security-Policy"));
        AssertOthers(response);
    }

    private static void AssertOthers(HttpResponseMessage response)
    {
        Assert.Equal("nosniff", Header(response, "X-Content-Type-Options"));
        Assert.Equal("strict-origin-when-cross-origin", Header(response, "Referrer-Policy"));
        Assert.Equal("camera=(), microphone=(), geolocation=()", Header(response, "Permissions-Policy"));
        Assert.False(response.Headers.Contains("Server"));
    }

    private static string Header(HttpResponseMessage response, string name) =>
        response.Headers.TryGetValues(name, out var values) ? Assert.Single(values) : $"no {name}";

    private static ApiFactory Start(string environment) => new(Backing.DeadSql, Backing.DeadRedis) { EnvironmentName = environment };
}
