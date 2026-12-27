using DarKhadija.Application.Problems;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Tells the error tracker about a problem, so that somebody gets an email about a new kind of it (016 FR-006). It never
/// throws and never waits; whoever calls it has written the problem to the log, which is all there is without a tracker.
/// </summary>
public interface IProblemReports
{
    /// <summary>What the API wrote to its log as an error.</summary>
    void Report(ServerProblem problem);

    /// <summary>What a website told about one of its pages, with nothing personal left in it.</summary>
    void Report(PageProblem problem);
}

/// <param name="Source">Who wrote it.</param>
/// <param name="Text">The text as it is in the log.</param>
/// <param name="RequestId">Finds the lines of the same request in the log.</param>
public sealed record ServerProblem(string Source, string Text, Exception? Exception, string? RequestId);

/// <param name="Page">The pattern of its address, such as /ar/account/orders/[number].</param>
public sealed record PageProblem(
    Website Website, ProblemKind Kind, string Message, IReadOnlyList<ProblemPlace> Places, string Page, string Release);
