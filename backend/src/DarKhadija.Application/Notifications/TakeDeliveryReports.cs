using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Notifications;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Application.Notifications;

/// <summary>
/// Notes what WhatsApp reports about messages it took (016): late, twice and in any order. What does not count any more
/// changes nothing, and neither does a report about a message nobody knows, so it always succeeds.
/// </summary>
/// <remarks>Each report is one statement of its own. When one fails, Meta sends all of them again.</remarks>
public sealed record TakeDeliveryReports(IReadOnlyList<DeliveryReport> Reports) : ICommand<Unit>, IWithoutTransaction;

internal sealed partial class TakeDeliveryReportsHandler(IAppDbContext db, ILogger<TakeDeliveryReportsHandler> logger)
    : ICommandHandler<TakeDeliveryReports, Unit>
{
    public async Task<Result<Unit>> HandleAsync(TakeDeliveryReports command, CancellationToken cancellationToken)
    {
        foreach (var report in command.Reports)
        {
            switch (report.Mark.Kind)
            {
                case MarkKind.Order:
                    await NoteOrderAsync(report, cancellationToken);
                    break;
                case MarkKind.Alert:
                    await NoteAlertAsync(report, cancellationToken);
                    break;
                case MarkKind.Code:
                    LogCode(report);
                    break;
            }
        }

        return new Unit();
    }

    private async Task NoteOrderAsync(DeliveryReport report, CancellationToken cancellationToken)
    {
        var (id, @try) = ((int)report.Mark.Id, report.Mark.Try);
        var message = db.OrderNotifications.Where(row => row.Id == id && row.Try == @try);
        if (report.Kind is not DeliveryReportKind.Failed)
        {
            var happened = report.Kind is DeliveryReportKind.Arrived ? NotificationEvent.ReachedHer : NotificationEvent.Taken;
            await message.NoteAsync(happened, report.At, cancellationToken, report.ProviderId);
            return;
        }

        var failure = report.HasNoWhatsApp ? NotificationFailure.NoWhatsApp : NotificationFailure.Refused;
        if (await message.NoteAsync(NotificationEvent.Refused, report.At, cancellationToken, failure: failure, code: report.Code) > 0)
        {
            LogFailed(logger, report.Mark, report.Code);
        }
    }

    private async Task NoteAlertAsync(DeliveryReport report, CancellationToken cancellationToken)
    {
        var id = (int)report.Mark.Id;
        var happened = report.Kind is DeliveryReportKind.Failed ? AlertEvent.Refused : AlertEvent.Taken;
        var count = await db.BackInStockAlerts.Where(row => row.Id == id).NoteAsync(happened, report.At, cancellationToken, report.ProviderId);
        if (count > 0 && report.Kind is DeliveryReportKind.Failed)
        {
            LogFailed(logger, report.Mark, report.Code);
        }
    }

    /// <summary>Codes are kept nowhere, so the log is the only place that knows how long they take (010, SC-001).</summary>
    private void LogCode(DeliveryReport report)
    {
        if (report.Kind is DeliveryReportKind.Failed)
        {
            LogCodeFailed(logger, report.Code);
        }
        else if (report.Kind is DeliveryReportKind.Arrived)
        {
            // Meta gives whole seconds, so a fast one can seem to arrive before it left.
            var seconds = (new DateTimeOffset(report.At).ToUnixTimeMilliseconds() - report.Mark.Id) / 1000.0;
            LogCodeArrived(logger, Math.Max(0, seconds));
        }
    }

    [LoggerMessage(LogLevel.Warning, "WhatsApp did not deliver the message {Mark}: error code {ErrorCode}")]
    private static partial void LogFailed(ILogger logger, MessageMark mark, int? errorCode);

    [LoggerMessage(LogLevel.Warning, "WhatsApp did not deliver a code: error code {ErrorCode}")]
    private static partial void LogCodeFailed(ILogger logger, int? errorCode);

    [LoggerMessage(LogLevel.Information, "A code arrived after {Seconds:0.0} seconds")]
    private static partial void LogCodeArrived(ILogger logger, double seconds);
}
