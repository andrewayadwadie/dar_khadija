using System.Text.Json;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>Sends a message about an order once more after it failed, for example because her number was wrong (016, US1).</summary>
/// <param name="Type">
/// As text, so one that does not exist is answered like one that the order does not have. It needs no version: which message
/// may go again is decided here.
/// </param>
public sealed record ResendOrderNotification(int OrderId, string Type) : ICommand<AdminOrderView>;

internal sealed class ResendOrderNotificationHandler(
    IAppDbContext db, ICurrentAdmin admin, IOrderLocks orders, IOutbox outbox, IClock clock)
    : ICommandHandler<ResendOrderNotification, AdminOrderView>
{
    public async Task<Result<AdminOrderView>> HandleAsync(ResendOrderNotification command, CancellationToken cancellationToken)
    {
        if (admin.Id is not { } adminId)
        {
            return AdminErrors.SessionEnded;
        }

        // Held, so the order does not move on meanwhile and two colleagues do not both send it.
        if (await orders.LockAsync(command.OrderId, cancellationToken) is not { } order)
        {
            return OrderErrors.NotFound;
        }

        var messages = await db.OrderNotifications.AsNoTracking().Where(row => row.OrderId == order.Id)
            .OrderBy(row => row.Id).ToListAsync(cancellationToken);
        if (messages.Find(row => row.Type.ToString() == command.Type) is not { } message)
        {
            return NotificationErrors.NotFound;
        }

        // Nobody is left to get it once she deleted her account.
        var hasCustomer = await db.Customers.AnyAsync(row => row.Id == order.CustomerId && row.DeletedAt == null, cancellationToken);
        var allowed = OrderNotification.CheckSendingAgain(message.State, isNewest: message == messages[^1] && hasCustomer);
        if (allowed.IsFailure)
        {
            return allowed.Error;
        }

        var now = clock.UtcNow;
        var isWaiting = await db.OrderNotifications.Where(row => row.Id == message.Id && row.Try == message.Try)
            .NoteAsync(NotificationEvent.SentAgain, now, cancellationToken);
        if (isWaiting == 0)
        {
            return NotificationErrors.NotFailed; // Its report came at this moment: she has it after all.
        }

        outbox.Add(new OrderNotificationDue(order.Id, message.Type, (byte)(message.Try + 1)));
        db.AuditLogs.Add(new AuditLog(
            AuditCategory.Change, AuditActions.OrderMessageResent, nameof(Order), $"{order.Id}", adminId, admin.Ip, now,
            JsonSerializer.Serialize(new { type = new { @new = message.Type.ToString() } })));
        await db.SaveChangesAsync(cancellationToken);
        return await AdminOrderView.ReadAsync(db, order.Id, now, cancellationToken);
    }
}
