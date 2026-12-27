using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Domain.Notifications;

/// <summary>
/// The WhatsApp message about one step of an order (016), one for each step at most. It knows neither her number, which
/// is read from her account when it is sent, nor its text. It stays when she deletes her account.
/// </summary>
/// <remarks>
/// After it was made it is changed only by single updates that name the state and the try they expect, see
/// <see cref="NotificationRules"/>.
/// </remarks>
public sealed class OrderNotification : Entity<int>
{
    public const int MaxProviderIdLength = 128;

    private OrderNotification()
    {
    }

    public int OrderId { get; private set; }

    public OrderNotificationType Type { get; private set; }

    /// <summary>1, and one more each time the staff send it again. A report about an earlier try is ignored.</summary>
    public byte Try { get; private set; }

    public NotificationState State { get; private set; }

    /// <summary>Since when it is in this state.</summary>
    public DateTime StateAt { get; private set; }

    public DateTime? SentAt { get; private set; }

    /// <summary>WhatsApp's id of the message, once it is known.</summary>
    public string? ProviderId { get; private set; }

    public NotificationFailure? Failure { get; private set; }

    /// <summary>WhatsApp's number for what went wrong last, listed in its documentation.</summary>
    public int? FailureCode { get; private set; }

    public DateTime CreatedAt { get; private set; }

    /// <summary>
    /// Which message a change of an order sends, if any: placing it, and every status but Preparing. A return says
    /// nothing, also when it makes the order Delivered.
    /// </summary>
    public static OrderNotificationType? TypeFor(OrderHistoryEntry change)
    {
        ArgumentNullException.ThrowIfNull(change);
        return (change.Kind, change.ToStatus) switch
        {
            (OrderEventKind.Placed, _) => OrderNotificationType.Placed,
            (OrderEventKind.StatusChanged, OrderStatus.Confirmed) => OrderNotificationType.Confirmed,
            (OrderEventKind.StatusChanged, OrderStatus.Shipped) => OrderNotificationType.Shipped,
            (OrderEventKind.StatusChanged, OrderStatus.Delivered) => OrderNotificationType.Delivered,
            (OrderEventKind.StatusChanged, OrderStatus.Cancelled) => OrderNotificationType.Cancelled,
            _ => null,
        };
    }

    public static OrderNotification For(int orderId, OrderNotificationType type, DateTime now) => new()
    {
        OrderId = orderId,
        Type = type,
        Try = 1,
        State = NotificationState.Waiting,
        StateAt = now,
        CreatedAt = now,
    };

    /// <summary>Whether the staff may send it once more.</summary>
    /// <param name="isNewest">No later step of the order has a message.</param>
    public static Result CheckSendingAgain(NotificationState state, bool isNewest) => state switch
    {
        NotificationState.Failed when isNewest => Result.Success(),
        NotificationState.Failed or NotificationState.Outdated => Result.Failure(NotificationErrors.Outdated),
        _ => Result.Failure(NotificationErrors.NotFailed),
    };
}
