using System.Diagnostics;
using System.IO.Compression;
using System.Text.RegularExpressions;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Problems;
using DarKhadija.Domain.Common;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;
using Sentry;
using Sentry.Protocol;

namespace DarKhadija.Infrastructure.Problems;

/// <summary>Without a tracker. The log has it already.</summary>
internal sealed class NoProblemReports : IProblemReports
{
    public void Report(ServerProblem problem)
    {
    }

    public void Report(PageProblem problem)
    {
    }
}

/// <summary>
/// Reports to GlitchTip on our own server with Sentry's client, which sends in the background and drops what does not get
/// through. It has a client of its own instead of the SDK's shared one, which would collect requests by itself.
/// </summary>
internal sealed partial class SentryProblemReports : IProblemReports, IDisposable
{
    /// <summary>
    /// Said twice. EF Core writes every refused command as an error, also a duplicate that a use case expects; when it
    /// matters, the exception comes again from whoever could not go on. The line about a request that ended with a 5xx
    /// follows the one that says why.
    /// </summary>
    private static readonly string[] Repeaters = ["Microsoft.EntityFrameworkCore", "Serilog.AspNetCore"];

    private readonly SentryClient _client;
    private readonly IExceptionTranslator _translator;

    public SentryProblemReports(ProblemSettings settings, IExceptionTranslator translator, IHostEnvironment? environment = null)
    {
        _translator = translator;
        var options = new SentryOptions
        {
            Dsn = settings.Dsn,
            Release = settings.Release,
            Environment = environment?.EnvironmentName.ToLowerInvariant() ?? "tools",
            SendDefaultPii = false,
            AttachStacktrace = false,
            AutoSessionTracking = false,
            SendClientReports = false,
            DisableFileWrite = true,
            MaxBreadcrumbs = 0,
            ReportAssembliesMode = ReportAssembliesMode.None,
            // It stays within the server.
            RequestBodyCompressionLevel = CompressionLevel.NoCompression,
        };
        options.SetBeforeSend(SentryCleaning.Clean);
        _client = new SentryClient(options);
    }

    public void Report(ServerProblem problem)
    {
        // An exception that has an answer for the caller, such as "somebody else was faster", is nothing to look at.
        var isExpected = problem.Exception is { } thrown &&
            (thrown is BadHttpRequestException || _translator.Translate(thrown) is { Type: not ErrorType.Unavailable });
        if (isExpected || Repeaters.Any(name => problem.Source.StartsWith(name, StringComparison.Ordinal)))
        {
            return;
        }

        var text = ProblemText.Clean(problem.Text);
        var report = new SentryEvent(problem.Exception) { Level = SentryLevel.Error, Logger = problem.Source, Message = text };
        // Each new kind of problem sends an email. The same text about another row or order is not a new kind.
        report.SetFingerprint([Digits().Replace(text, "#"), .. problem.Exception is { } exception ? PlaceOf(exception) : []]);
        report.SetTag("website", "api");
        if (problem.RequestId is { } request)
        {
            report.SetTag("request", request);
        }

        _client.CaptureEvent(report);
    }

    public void Report(PageProblem problem)
    {
        var website = problem.Website.ToString().ToLowerInvariant();
        var report = new SentryEvent
        {
            Level = SentryLevel.Error,
            Platform = "javascript",
            Release = problem.Release,
            TransactionName = problem.Page,
            SentryExceptions =
            [
                new SentryException
                {
                    Type = problem.Kind.ToString(),
                    Value = problem.Message,
                    Stacktrace = problem.Places.Count == 0 ? null : new SentryStackTrace
                    {
                        // The tracker wants the place where it happened last.
                        Frames = [.. problem.Places.Reverse().Select(place => new SentryStackFrame
                        {
                            Function = place.Function,
                            FileName = place.File,
                            LineNumber = place.Line,
                            ColumnNumber = place.Column,
                            InApp = true,
                        })],
                    },
                },
            ],
        };
        report.SetFingerprint([website, problem.Kind.ToString(), problem.Message, problem.Page]);
        report.SetTag("website", website);
        _client.CaptureEvent(report);
    }

    /// <summary>Sends what still waits, for at most 2 seconds.</summary>
    public void Dispose() => _client.Dispose();

    /// <summary>What was thrown first, and the first place of our own code on its way.</summary>
    private static string[] PlaceOf(Exception exception)
    {
        var first = exception.WithInner().Last();
        var ours = new StackTrace(exception).GetFrames().Concat(new StackTrace(first).GetFrames())
            .Select(frame => frame.GetMethod()?.DeclaringType?.FullName)
            .FirstOrDefault(name => name?.StartsWith("DarKhadija.", StringComparison.Ordinal) == true);
        return [first.GetType().FullName!, ours ?? "elsewhere"];
    }

    [GeneratedRegex(@"\d+")]
    private static partial Regex Digits();
}
