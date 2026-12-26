using System.Text.Json;
using DarKhadija.Application.Abstractions;

namespace DarKhadija.Application.Outbox;

/// <summary>How an event is written into its row and read back.</summary>
public static class OutboxPayload
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static string Write<TEvent>(TEvent happened)
        where TEvent : IOutboxEvent => JsonSerializer.Serialize(happened, Json);

    public static TEvent Read<TEvent>(string payload)
        where TEvent : IOutboxEvent => JsonSerializer.Deserialize<TEvent>(payload, Json)
        ?? throw new JsonException($"A row of {TEvent.Type} is empty.");
}
