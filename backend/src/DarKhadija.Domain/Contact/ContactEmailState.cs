namespace DarKhadija.Domain.Contact;

/// <summary>Whether the brand got a message by email (014, FR-013).</summary>
public enum ContactEmailState : byte
{
    Waiting = 1,
    Sent = 2,

    /// <summary>It failed for a whole day, and nothing tries again.</summary>
    Failed = 3,

    /// <summary>No brand email was set, so it was never sent, also not after one was set.</summary>
    NoAddress = 4,
}
