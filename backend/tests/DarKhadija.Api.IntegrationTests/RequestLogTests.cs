using System.Collections.Concurrent;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;
using Serilog.Events;

namespace DarKhadija.Api.IntegrationTests;

public sealed class RequestLogTests
{
    [Fact]
    public async Task Each_request_is_logged_with_its_correlation_id_but_not_its_query()
    {
        var log = new LogCapture();
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
        {
            TestServices = services => services.AddSingleton<ILogEventSink>(log),
        };
        using var client = api.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/ping?phone=01000000000");
        request.Headers.Add("X-Correlation-Id", "log-test");

        await client.SendAsync(request, TestContext.Current.CancellationToken);

        // Written just after the response has been sent.
        await Eventually.TrueAsync(() => Task.FromResult(log.For("log-test").Any()), TimeSpan.FromSeconds(10));
        var line = Assert.Single(log.For("log-test"), text => text.Contains("/api/v1/ping", StringComparison.Ordinal));
        Assert.Contains("200", line);
        Assert.DoesNotContain("01000000000", line);
    }

    private sealed class LogCapture : ILogEventSink
    {
        private readonly ConcurrentQueue<LogEvent> _events = new();

        public void Emit(LogEvent logEvent) => _events.Enqueue(logEvent);

        public IEnumerable<string> For(string correlationId) => _events
            .Where(entry => entry.Properties.TryGetValue("CorrelationId", out var value)
                && value is ScalarValue { Value: string id } && id == correlationId)
            .Select(entry => entry.RenderMessage(System.Globalization.CultureInfo.InvariantCulture));
    }
}
