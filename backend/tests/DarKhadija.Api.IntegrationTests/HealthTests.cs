using System.Diagnostics;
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

    [Theory]
    [InlineData(false)] // Connections are refused.
    [InlineData(true)] // Connections stay open but nothing answers, as when a container has just stopped.
    public async Task Answers_quickly_when_the_database_goes_away(bool silent)
    {
        await using var database = backing.NewDatabase();
        using var forwarder = new TcpForwarder(database.DataSource);
        forwarder.Open();
        await using var api = new ApiFactory(database.Through($"127.0.0.1,{forwarder.Port}", connectTimeout: 15), backing.Redis);
        using var client = api.CreateClient();
        await Eventually.TrueAsync(
            async () => (await client.GetAsync(Health, TestContext.Current.CancellationToken)).IsSuccessStatusCode,
            TimeSpan.FromMinutes(2));

        if (silent)
        {
            forwarder.Freeze();
        }
        else
        {
            forwarder.Close();
        }

        var start = Stopwatch.GetTimestamp();
        var response = await client.GetAsync(Health, TestContext.Current.CancellationToken);
        var elapsed = Stopwatch.GetElapsedTime(start);
        forwarder.Close(); // Or the API waits for the silent connections while it stops.

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        // Each check may take 5 seconds. Hosting gives up on an answer that takes much longer.
        Assert.InRange(elapsed.TotalSeconds, 0, 8);
    }
}
