namespace DarKhadija.Domain.Contact;

/// <summary>How far the staff are with a message (014, FR-004).</summary>
public enum ContactMessageStatus : byte
{
    /// <summary>Nobody has it yet, whether or not somebody read it.</summary>
    New = 1,

    InProgress = 2,

    /// <summary>Set by hand: opening WhatsApp does not prove that an answer was sent.</summary>
    Replied = 3,

    Closed = 4,

    /// <summary>In none of the other lists, and deleted 30 days after it was marked.</summary>
    Spam = 5,
}
