using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;

namespace DarKhadija.Infrastructure.Outbox;

/// <summary>Something that has to be sent (014). Only the outbox itself reads and changes these rows.</summary>
internal sealed class OutboxMessage : Entity<long>
{
    public const int MaxTypeLength = 100;

    public const int MaxPayloadLength = 1000;

    public const int RetentionDays = 30;

    private OutboxMessage()
    {
    }

    public OutboxMessage(string type, OutboxLane lane, string payload, DateTime createdAt)
    {
        Type = type;
        Lane = lane;
        Payload = payload.Length <= MaxPayloadLength
            ? payload
            : throw new InvalidOperationException($"{type} holds more than ids.");
        CreatedAt = createdAt;
        NextTryAt = createdAt;
    }

    public string Type { get; private set; } = "";

    /// <summary>Prompt in the database when it is not named, for the copy of before 016 that writes during a release.</summary>
    public OutboxLane Lane { get; private set; }

    /// <summary>Its event as JSON: ids, never anything personal.</summary>
    public string Payload { get; private set; } = "";

    public DateTime CreatedAt { get; private set; }

    /// <summary>Moved on when a server takes the row, so it comes back by itself if that server dies.</summary>
    public DateTime NextTryAt { get; private set; }

    /// <summary>With the one that is running.</summary>
    public int Attempts { get; private set; }

    public DateTime? ProcessedAt { get; private set; }

    /// <summary>When it was given up.</summary>
    public DateTime? FailedAt { get; private set; }
}
