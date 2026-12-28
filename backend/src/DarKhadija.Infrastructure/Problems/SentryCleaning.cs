using DarKhadija.Application.Problems;
using Microsoft.Data.SqlClient;
using Sentry;
using Sentry.Protocol;

namespace DarKhadija.Infrastructure.Problems;

/// <summary>
/// The last step before a report leaves (016 FR-006). It makes a new report of the few things that may go, so whatever the
/// SDK adds by itself, today or after an update, stays here: users, requests, breadcrumbs, names of machines.
/// </summary>
internal static class SentryCleaning
{
    public static SentryEvent Clean(SentryEvent full)
    {
        var clean = new SentryEvent
        {
            Level = full.Level,
            Logger = full.Logger,
            Platform = full.Platform,
            Release = full.Release,
            Environment = full.Environment,
            TransactionName = full.TransactionName,
            Message = full.Message?.Message is { } text ? ProblemText.Clean(text) : null,
            SentryExceptions = full.SentryExceptions?.Select(each => Clean(each, full.Exception)).ToList(),
        };
        clean.SetFingerprint(full.Fingerprint);
        foreach (var (name, value) in full.Tags)
        {
            clean.SetTag(name, value);
        }

        return clean;
    }

    /// <summary>The exception and everything inside it, the outermost first.</summary>
    public static IEnumerable<Exception> WithInner(this Exception exception) => exception switch
    {
        AggregateException many => many.InnerExceptions.SelectMany(WithInner).Prepend(many),
        { InnerException: { } inner } => inner.WithInner().Prepend(exception),
        _ => [exception],
    };

    private static SentryException Clean(SentryException each, Exception? thrown) => new()
    {
        Type = each.Type,
        Module = each.Module,
        Stacktrace = each.Stacktrace,
        // The text of the database can hold any value of a row, so nothing of it is taken.
        Value = thrown?.WithInner().OfType<SqlException>().FirstOrDefault(sql => sql.Message == each.Value) is { } sql
            ? $"Error {sql.Number}, state {sql.State}, in {(sql.Procedure is { Length: > 0 } procedure ? procedure : "a query")}"
            : ProblemText.Clean(each.Value),
    };
}
