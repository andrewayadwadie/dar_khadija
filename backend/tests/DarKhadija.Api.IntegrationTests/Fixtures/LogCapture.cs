using System.Collections.Concurrent;
using System.Globalization;
using Serilog.Core;
using Serilog.Events;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>Everything the API writes to its log.</summary>
internal sealed class LogCapture : ILogEventSink
{
    private readonly ConcurrentQueue<LogEvent> _events = new();

    public void Emit(LogEvent logEvent) => _events.Enqueue(logEvent);

    public IEnumerable<string> For(string correlationId) => _events
        .Where(entry => entry.Properties.TryGetValue("CorrelationId", out var value)
            && value is ScalarValue { Value: string id } && id == correlationId)
        .Select(entry => entry.RenderMessage(CultureInfo.InvariantCulture));

    /// <summary>What somebody has to look at.</summary>
    public IReadOnlyList<string> Errors() => [.. _events
        .Where(entry => entry.Level >= LogEventLevel.Error)
        .Select(entry => entry.RenderMessage(CultureInfo.InvariantCulture))];

    /// <summary>Every line with all its properties, shown or not.</summary>
    public IReadOnlyList<string> Everything() => [.. _events.Select(entry =>
        entry.RenderMessage(CultureInfo.InvariantCulture) + " " + string.Join(' ', entry.Properties.Values) + " " + entry.Exception)];
}
