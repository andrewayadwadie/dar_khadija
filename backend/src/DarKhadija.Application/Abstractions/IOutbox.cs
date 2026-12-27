namespace DarKhadija.Application.Abstractions;

/// <summary>Rows of one lane never wait for those of the other (016).</summary>
public enum OutboxLane : byte
{
    /// <summary>Somebody waits for it. One after the other.</summary>
    Prompt = 1,

    /// <summary>Hundreds may come at once. Four side by side.</summary>
    Bulk = 2,
}

/// <summary>
/// Something that has to be told to somebody outside once a change is saved. It holds only ids, never a name, a phone or
/// a text: whoever handles it reads the rest, so what was deleted meanwhile is not sent.
/// </summary>
public interface IOutboxEvent
{
    /// <summary>A stable name, such as "contact.message-received": rows with it may wait while a new version is installed.</summary>
    static abstract string Type { get; }

    static virtual OutboxLane Lane => OutboxLane.Prompt;
}

/// <summary>Promises that something is sent (014). Nothing is ever sent straight from a use case.</summary>
public interface IOutbox
{
    /// <summary>
    /// Adds a row to the caller's own changes, so the promise is saved with them or not at all. Its handler runs a few
    /// seconds later, and again for a day while it fails.
    /// </summary>
    void Add<TEvent>(TEvent happened)
        where TEvent : IOutboxEvent;
}
