using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Notifications;

/// <summary>A message about this step of an order is to be sent (016). Handled by <see cref="SendOrderNotification"/>.</summary>
/// <param name="Try">Which one: the staff may send it again, see <see cref="OrderNotification.Try"/>.</param>
public sealed record OrderNotificationDue(int OrderId, OrderNotificationType Step, byte Try) : IOutboxEvent
{
    public static string Type => "order.notification";
}

/// <summary>
/// Promises the message about a change of an order (016, FR-001). Everything here is saved with the change or not at all,
/// so a change that was refused tells her nothing, and one that was saved does so once.
/// </summary>
internal sealed class OrderNotices(IAppDbContext db, IOutbox outbox, IClock clock)
{
    /// <summary>
    /// For the last thing that happened to the order, if she is told about it. To be called while its row is held and
    /// before the changes are saved. A new order needs its id already.
    /// </summary>
    public async Task AddAsync(Order order, CancellationToken cancellationToken)
    {
        if (OrderNotification.TypeFor(order.History[^1]) is not { } step)
        {
            return;
        }

        var now = clock.UtcNow;
        if (step is not OrderNotificationType.Placed)
        {
            // One that WhatsApp was asked about may have been sent, so it waits for its report.
            await db.OrderNotifications.Where(row => row.OrderId == order.Id && row.State != NotificationState.Sending)
                .NoteAsync(NotificationEvent.Overtaken, now, cancellationToken);
        }

        var message = OrderNotification.For(order.Id, step, now);
        db.OrderNotifications.Add(message);
        outbox.Add(new OrderNotificationDue(order.Id, step, message.Try));
    }
}
