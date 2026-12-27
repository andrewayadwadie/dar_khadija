using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Notifications;

public static class NotificationErrors
{
    public static readonly Error NotFound = new(
        "NOTIFICATION_NOT_FOUND", "There is no message about this step of the order.", ErrorType.NotFound);

    /// <summary>It arrived or is still on its way, so sending it again could make two of it.</summary>
    public static readonly Error NotFailed = new("NOTIFICATION_NOT_FAILED", "This message did not fail.", ErrorType.Conflict);

    /// <summary>The order has moved on.</summary>
    public static readonly Error Outdated = new("NOTIFICATION_OUTDATED", "This message is no longer needed.", ErrorType.Conflict);

    /// <summary>For the outbox only: WhatsApp was not reached or refused it for now.</summary>
    public static readonly Error NotSent = new("NOTIFICATION_NOT_SENT", "WhatsApp did not take the message.", ErrorType.Unavailable);

    /// <summary>For the outbox only: it may have been sent, so its report is waited for.</summary>
    public static Error Unsure(TimeSpan wait) => new(
        "NOTIFICATION_UNSURE", "Nobody knows yet whether WhatsApp took the message.", ErrorType.Unavailable) { RetryAfter = wait };
}
