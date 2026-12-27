using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>In place of GlitchTip: a real server on this machine that keeps every report as it came over the wire.</summary>
internal sealed class FakeGlitchTip : IAsyncDisposable
{
    private readonly WebApplication _server;
    private readonly ConcurrentQueue<string> _bodies = new();

    private FakeGlitchTip()
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        _server = builder.Build();
        _server.MapPost("/api/7/envelope/", async (HttpRequest request) =>
        {
            using var reader = new StreamReader(request.Body);
            _bodies.Enqueue(string.Join('\n', request.Headers.Select(header => $"{header.Key}: {header.Value}")) + "\n\n" + await reader.ReadToEndAsync());
            return Results.Json(new { });
        });
    }

    public string Dsn => $"{_server.Urls.Single().Replace("://", "://publickey@", StringComparison.Ordinal)}/7";

    /// <summary>Everything that came, with the headers.</summary>
    public string Everything => string.Join('\n', _bodies);

    /// <summary>The reports in it. An envelope has a line about itself, then a line about its content, then the content.</summary>
    public IReadOnlyList<JsonElement> Reports => [.. _bodies
        .Select(body => body.Split("\n\n", 2)[1].Split('\n'))
        .Where(lines => lines[1].Contains("\"event\"", StringComparison.Ordinal))
        .Select(lines => JsonSerializer.Deserialize<JsonElement>(lines[2]))];

    public static async Task<FakeGlitchTip> StartAsync()
    {
        var fake = new FakeGlitchTip();
        await fake._server.StartAsync(TestContext.Current.CancellationToken);
        return fake;
    }

    /// <summary>Waits until so many have come, and fails when there are more.</summary>
    public async Task<IReadOnlyList<JsonElement>> ReportsAsync(int count)
    {
        await Eventually.TrueAsync(() => Task.FromResult(Reports.Count >= count), TimeSpan.FromSeconds(10));
        Assert.Equal(count, Reports.Count);
        return Reports;
    }

    public ValueTask DisposeAsync() => _server.DisposeAsync();
}
