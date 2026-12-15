using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;

namespace DarKhadija.Api.IntegrationTests;

public sealed class HealthTests(Backing backing)
{
    private static readonly Uri Health = new("/health", UriKind.Relative);

    [Fact]
    public async Task Healthy_when_database_and_cache_answer()
    {
        await using var database = backing.NewDatabase();
        await using var api = new ApiFactory(database.ConnectionString, backing.Redis);
        using var client = api.CreateClient();

        // The database appears once the background migration has run.
        await Eventually.TrueAsync(
            async () => (await client.GetAsync(Health, TestContext.Current.CancellationToken)).IsSuccessStatusCode,
            TimeSpan.FromMinutes(2));

        var body = await client.GetFromJsonAsync<JsonElement>(Health, TestContext.Current.CancellationToken);
        Assert.Equal("Healthy", body.GetProperty("status").GetString());
        Assert.Equal("Healthy", body.GetProperty("entries").GetProperty("database").GetProperty("status").GetString());
        Assert.Equal("Healthy", body.GetProperty("entries").GetProperty("cache").GetProperty("status").GetString());
    }

    [Fact]
    public async Task Reports_503_but_keeps_running_when_database_and_cache_are_down()
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis);
        using var client = api.CreateClient();

        var response = await client.GetAsync(Health, TestContext.Current.CancellationToken);
        var text = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        // The whole body: nothing about servers, versions or exceptions may appear in it.
        Assert.Equal(
            """{"status":"Unhealthy","entries":{"database":{"status":"Unhealthy"},"cache":{"status":"Unhealthy"}}}""",
            text);

        var ping = await client.GetAsync(new Uri("/api/v1/ping", UriKind.Relative), TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.OK, ping.StatusCode);
    }
}
