using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests;

public sealed class ApiContractTests : IAsyncDisposable
{
    private readonly ApiFactory _api = new(Backing.DeadSql, Backing.DeadRedis);

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Ping_returns_the_version_and_utc_time()
    {
        var body = await GetJsonAsync("/api/v1/ping");

        Assert.Matches(@"^\d+\.\d+\.\d+$", body.GetProperty("version").GetString());
        var time = body.GetProperty("time").GetDateTime();
        Assert.Equal(DateTimeKind.Utc, time.Kind);
        Assert.Equal(DateTime.UtcNow, time, TimeSpan.FromMinutes(1));
    }

    [Fact]
    public async Task Document_describes_ping_health_and_errors()
    {
        var document = await GetJsonAsync("/openapi/v1.json");
        var paths = document.GetProperty("paths");
        var schemas = document.GetProperty("components").GetProperty("schemas");

        var ping = paths.GetProperty("/api/v1/ping").GetProperty("get");
        Assert.Equal("ping", ping.GetProperty("operationId").GetString());
        Assert.Equal("#/components/schemas/Ping", SchemaOf(ping, "200", "application/json"));
        Assert.Equal("#/components/schemas/Problem", SchemaOf(ping, "default", "application/problem+json"));

        var health = paths.GetProperty("/health").GetProperty("get");
        Assert.Equal("#/components/schemas/Health", SchemaOf(health, "200", "application/json"));
        Assert.Equal("#/components/schemas/Health", SchemaOf(health, "503", "application/json"));

        Assert.Equal(["version", "time"], Required(schemas, "Ping"));
        Assert.Equal(["status", "entries"], Required(schemas, "Health"));
        Assert.Equal(["title", "status", "code", "traceId"], Required(schemas, "Problem"));
        Assert.Equal("integer",
            schemas.GetProperty("Problem").GetProperty("properties").GetProperty("status").GetProperty("type").GetString());
    }

    /// <summary>T007 (015): order lines keep the cost price too, and no answer has it.</summary>
    [Fact]
    public async Task Only_the_product_editor_knows_the_cost_price()
    {
        var document = await GetJsonAsync("/openapi/v1.json");
        var schemas = document.GetProperty("components").GetProperty("schemas").EnumerateObject().ToList();

        Assert.Equal(["ProductBody", "ProductView"], schemas
            .Where(schema => schema.Value.GetRawText().Contains("cost", StringComparison.OrdinalIgnoreCase))
            .Select(schema => schema.Name).Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task Reference_page_opens_in_development()
    {
        using var client = _api.CreateClient();
        var response = await client.GetAsync(new Uri("/scalar", UriKind.Relative), TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
    }

    [Theory]
    [InlineData("/scalar")]
    [InlineData("/openapi/v1.json")]
    public async Task Reference_is_not_published_in_production(string path)
    {
        await using var production = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
        {
            EnvironmentName = Environments.Production,
        };
        using var client = production.CreateClient();

        var response = await client.GetAsync(new Uri(path, UriKind.Relative), TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData("http://localhost:3000", true)]
    [InlineData("http://localhost:3001", true)]
    [InlineData("https://example.com", false)]
    public async Task Only_the_two_apps_may_call_from_a_browser(string origin, bool allowed)
    {
        using var client = _api.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/ping");
        request.Headers.Add("Origin", origin);

        var response = await client.SendAsync(request, TestContext.Current.CancellationToken);

        Assert.Equal(allowed, response.Headers.Contains("Access-Control-Allow-Origin"));
    }

    private async Task<JsonElement> GetJsonAsync(string path)
    {
        using var client = _api.CreateClient();
        return await client.GetFromJsonAsync<JsonElement>(
            new Uri(path, UriKind.Relative), TestContext.Current.CancellationToken);
    }

    private static string? SchemaOf(JsonElement operation, string status, string mediaType) => operation
        .GetProperty("responses").GetProperty(status).GetProperty("content").GetProperty(mediaType)
        .GetProperty("schema").GetProperty("$ref").GetString();

    private static IEnumerable<string?> Required(JsonElement schemas, string name) =>
        schemas.GetProperty(name).GetProperty("required").EnumerateArray().Select(item => item.GetString());
}
