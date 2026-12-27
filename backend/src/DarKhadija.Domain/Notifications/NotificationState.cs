namespace DarKhadija.Domain.Notifications;

/// <summary>Where a message about an order is (016). What may follow what is in <see cref="NotificationRules"/>.</summary>
public enum NotificationState : byte
{
    Waiting = 1,

    /// <summary>WhatsApp was asked, and nobody knows yet whether it took the message.</summary>
    Sending = 2,

    /// <summary>WhatsApp took it.</summary>
    Sent = 3,

    /// <summary>It is on her phone. Whether she read it is not kept.</summary>
    Arrived = 4,
    Failed = 5,

    /// <summary>The order moved on before it was sent.</summary>
    Outdated = 6,
}

/// <summary>Why a message did not get to her.</summary>
public enum NotificationFailure : byte
{
    /// <summary>Her number has no WhatsApp, or cannot receive messages.</summary>
    NoWhatsApp = 1,

    /// <summary>WhatsApp took it and did not deliver it.</summary>
    Refused = 2,

    /// <summary>It could not be sent for a whole day.</summary>
    GivenUp = 3,
}

/// <summary>What can happen to a message.</summary>
public enum NotificationEvent
{
    /// <summary>WhatsApp is about to be asked. Saved on its own, before asking.</summary>
    Started,

    /// <summary>WhatsApp took it, or reports that it was sent.</summary>
    Taken,

    /// <summary>WhatsApp reports that it is on her phone, or that she read it.</summary>
    ReachedHer,

    /// <summary>WhatsApp will never deliver it.</summary>
    Refused,

    /// <summary>It has surely not been sent, and is tried again later.</summary>
    PutBack,

    /// <summary>It was tried for a whole day.</summary>
    GivenUp,

    /// <summary>A newer message of the same order exists.</summary>
    Overtaken,

    /// <summary>The staff want it sent once more.</summary>
    SentAgain,
}
