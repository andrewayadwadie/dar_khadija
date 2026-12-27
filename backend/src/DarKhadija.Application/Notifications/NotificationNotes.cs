using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Notifications;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Notifications;

/// <summary>
/// Notes what happened to a message, in one statement that names the states in which it counts (016). The answer of
/// WhatsApp, its reports, another server and the staff may all come at the same moment, and none undoes the other.
/// </summary>
internal static class NotificationNotes
{
    /// <param name="rows">One message, with the try it is about.</param>
    /// <param name="failure">With <see cref="NotificationEvent.Refused"/> and <see cref="NotificationEvent.GivenUp"/>.</param>
    /// <param name="code">WhatsApp's number for what went wrong.</param>
    /// <returns>0 when it did not count any more.</returns>
    public static Task<int> NoteAsync(
        this IQueryable<OrderNotification> rows, NotificationEvent happened, DateTime at, CancellationToken cancellationToken,
        string? providerId = null, NotificationFailure? failure = null, int? code = null)
    {
        var from = NotificationRules.StatesFor(happened);
        var to = NotificationRules.Next(from[0], happened)!.Value; // Wherever it counts, it leads to the same state.
        var id = providerId is { Length: <= OrderNotification.MaxProviderIdLength } ? providerId : null;
        return rows.Where(row => from.Contains(row.State)).ExecuteUpdateAsync(
            set =>
            {
                set.SetProperty(row => row.State, to).SetProperty(row => row.StateAt, at).SetProperty(row => row.Failure, failure);
                if (happened is not (NotificationEvent.GivenUp or NotificationEvent.Overtaken))
                {
                    set.SetProperty(row => row.FailureCode, code); // Those two leave the last refusal to be read.
                }

                if (happened is NotificationEvent.Taken or NotificationEvent.ReachedHer)
                {
                    set.SetProperty(row => row.SentAt, row => row.SentAt ?? at).SetProperty(row => row.ProviderId, row => row.ProviderId ?? id);
                }

                if (happened is NotificationEvent.SentAgain)
                {
                    set.SetProperty(row => row.Try, row => (byte)(row.Try + 1))
                        .SetProperty(row => row.SentAt, (DateTime?)null).SetProperty(row => row.ProviderId, (string?)null);
                }
            },
            cancellationToken);
    }

    /// <summary>The same for an alert that a size is back.</summary>
    public static Task<int> NoteAsync(
        this IQueryable<BackInStockAlert> rows, AlertEvent happened, DateTime at, CancellationToken cancellationToken, string? providerId = null)
    {
        var from = BackInStockAlert.StatesFor(happened);
        var to = BackInStockAlert.Next(from[0], happened)!.Value;
        var id = providerId is { Length: <= BackInStockAlert.MaxProviderIdLength } ? providerId : null;
        return rows.Where(row => from.Contains(row.State)).ExecuteUpdateAsync(
            set =>
            {
                set.SetProperty(row => row.State, to).SetProperty(row => row.StateAt, at);
                if (happened is AlertEvent.Taken)
                {
                    set.SetProperty(row => row.ProviderId, row => row.ProviderId ?? id);
                }
            },
            cancellationToken);
    }
}
