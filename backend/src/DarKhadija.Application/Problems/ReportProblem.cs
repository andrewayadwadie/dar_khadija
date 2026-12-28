using System.Text.RegularExpressions;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Application.Problems;

public enum Website
{
    Storefront,
    Dashboard,
}

/// <summary>How a website noticed it.</summary>
public enum ProblemKind
{
    /// <summary>A script stopped.</summary>
    Script,

    /// <summary>Something that was waited for failed, and nobody looked after it.</summary>
    Promise,

    /// <summary>A page or a part of it could not be drawn, and the visitor saw the error page.</summary>
    Page,

    /// <summary>The website's own server.</summary>
    Server,
}

/// <summary>An error of one of the websites (016 FR-006). Whatever it holds is taken as something a stranger wrote.</summary>
public sealed record ReportProblem(Website App, ProblemKind Kind, string? Message, string? Stack, string? Page, string? Release)
    : ICommand<Unit>, IWithoutTransaction;

internal sealed partial class ReportProblemHandler(IProblemReports reports, ILogger<ReportProblemHandler> logger)
    : ICommandHandler<ReportProblem, Unit>
{
    public Task<Result<Unit>> HandleAsync(ReportProblem command, CancellationToken cancellationToken)
    {
        var problem = new PageProblem(
            command.App, command.Kind, ProblemText.Clean(command.Message), ProblemPlaces.Read(command.Stack),
            ProblemText.Clean(command.Page), ReleaseName().IsMatch(command.Release ?? "") ? command.Release! : "unknown");

        // A warning: an error of the log would be reported a second time.
        LogProblem(logger, problem.Website, problem.Kind, problem.Page, problem.Message, problem.Places is [var first, ..] ? first : null, problem.Release);
        reports.Report(problem);
        return Task.FromResult<Result<Unit>>(default(Unit));
    }

    [GeneratedRegex(@"\A[A-Za-z0-9._-]{1,64}\z")]
    private static partial Regex ReleaseName();

    [LoggerMessage(LogLevel.Warning, "{Website} reports a problem ({Kind}) on {Page}: {Text} at {Place}, release {Release}")]
    private static partial void LogProblem(
        ILogger logger, Website website, ProblemKind kind, string page, string text, ProblemPlace? place, string release);
}
