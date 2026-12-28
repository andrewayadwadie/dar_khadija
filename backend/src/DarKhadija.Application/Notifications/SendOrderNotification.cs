using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Notifications;

/// <summary>
/// Sends a message about an order to the number of her account now, not to the recipient of the parcel, who may know
/// nothing of the order (016, FR-001). WhatsApp cannot recognise a repeated message. So before it is asked, that is noted
/// on its own, and whoever finds a message in that state waits for its report before asking again.
/// </summary>
internal sealed class SendOrderNotification(IAppDbContext db, INotificationSender sender, IClock clock)
    : OutboxHandler<OrderNotificationDue>
{
    protected override async Task<Result<Unit>> HandleAsync(OrderNotificationDue happened, CancellationToken cancellationToken)
    {
        if (await ReadAsync(happened, cancellationToken) is not { } message
            || NotificationRules.Next(message.State, NotificationEvent.Started) is null)
        {
            return new Unit(); // It went, it failed, or it is not needed any more, and only the outbox does not know.
        }

        var now = clock.UtcNow;
        if (NotificationRules.WaitForReport(message.State, message.StateAt, now) is { } left)
        {
            return NotificationErrors.Unsure(left);
        }

        // A blocked customer still gets her parcel, so she still hears about it.
        if (message.IsOvertaken || message.Phone is null)
        {
            await Find(happened).NoteAsync(NotificationEvent.Overtaken, now, cancellationToken);
            return new Unit();
        }

        // Whoever changed it since it was read, another server or a newer step of the order, decides about it.
        var isMine = await Find(happened)
            .Where(row => row.State == message.State && row.StateAt == message.StateAt
                && !db.OrderNotifications.Any(newer => newer.OrderId == row.OrderId && newer.Id > row.Id))
            .NoteAsync(NotificationEvent.Started, now, cancellationToken);
        if (isMine == 0)
        {
            return NotificationErrors.NotSent;
        }

        var answer = await sender.SendAsync(
            message.Phone, WhatsAppTexts.ForOrder(happened.Step, message.Number, message.Amount, message.Discount, message.Language),
            MessageMark.ForOrder(message.Id, happened.Try), cancellationToken);
        return await NoteAsync(happened, answer);
    }

    protected override Task GiveUpAsync(OrderNotificationDue happened, CancellationToken cancellationToken) => Find(happened).NoteAsync(
        NotificationEvent.GivenUp, clock.UtcNow, cancellationToken, failure: NotificationFailure.GivenUp);

    /// <summary>Also while the API is stopping: what is not noted now waits ten minutes for a report.</summary>
    private async Task<Result<Unit>> NoteAsync(OrderNotificationDue happened, SendingAnswer answer)
    {
        var (row, now) = (Find(happened), clock.UtcNow);
        switch (answer)
        {
            case { Outcome: SendingOutcome.Taken }:
                await row.NoteAsync(NotificationEvent.Taken, now, CancellationToken.None, answer.ProviderId);
                return new Unit();
            case { Outcome: SendingOutcome.Refused, HasNoWhatsApp: true }:
                await row.NoteAsync(
                    NotificationEvent.Refused, now, CancellationToken.None, failure: NotificationFailure.NoWhatsApp, code: answer.Code);
                return new Unit();
            case { Outcome: SendingOutcome.Unsure }:
                return NotificationErrors.Unsure(NotificationRules.ReportWithin);
            default:
                await row.NoteAsync(NotificationEvent.PutBack, now, CancellationToken.None, code: answer.Code);
                return NotificationErrors.NotSent;
        }
    }

    private IQueryable<OrderNotification> Find(OrderNotificationDue happened) => db.OrderNotifications.Where(row =>
        row.OrderId == happened.OrderId && row.Type == happened.Step && row.Try == happened.Try);

    private Task<Message?> ReadAsync(OrderNotificationDue happened, CancellationToken cancellationToken) => (
        from row in Find(happened)
        join order in db.Orders on row.OrderId equals order.Id
        join customer in db.Customers on order.CustomerId equals customer.Id
        select new Message(
            row.Id, row.State, row.StateAt, db.OrderNotifications.Any(newer => newer.OrderId == row.OrderId && newer.Id > row.Id),
            order.Number, order.AmountToCollect, order.Discount + order.ShippingDiscount, order.Locale,
            customer.DeletedAt == null ? customer.Phone : null)).SingleOrDefaultAsync(cancellationToken);

    /// <param name="IsOvertaken">A later step of the order has its own message.</param>
    /// <param name="Phone">Null once she deleted her account.</param>
    private sealed record Message(
        int Id, NotificationState State, DateTime StateAt, bool IsOvertaken, string Number, decimal Amount, decimal Discount,
        Language Language, PhoneNumber? Phone);
}
