using System.Globalization;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using Serilog.Core;
using Serilog.Events;
using Serilog.Formatting.Display;

namespace DarKhadija.Api.Problems;

/// <summary>
/// Whatever the API writes to its log as an error is also told to the error tracker (016 FR-006): an exception nobody
/// expected, a message or an email that was given up, a service that cannot be reached.
/// </summary>
internal sealed class ProblemLogSink(IProblemReports reports) : ILogEventSink
{
    /// <summary>As in the log itself: names without quotes, which would be taken for a quoted text.</summary>
    private static readonly MessageTemplateTextFormatter Line = new("{Message:lj}", CultureInfo.InvariantCulture);

    public void Emit(LogEvent logEvent)
    {
        if (logEvent.Level < LogEventLevel.Error)
        {
            return;
        }

        using var text = new StringWriter(CultureInfo.InvariantCulture);
        Line.Format(logEvent, text);
        reports.Report(new ServerProblem(
            TextOf(logEvent, Constants.SourceContextPropertyName) ?? "", text.ToString(), logEvent.Exception,
            TextOf(logEvent, nameof(CorrelationId))));
    }

    private static string? TextOf(LogEvent logEvent, string property) =>
        logEvent.Properties.TryGetValue(property, out var value) && value is ScalarValue { Value: string text } ? text : null;
}
