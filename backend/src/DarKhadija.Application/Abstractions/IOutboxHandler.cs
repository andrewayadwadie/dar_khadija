using DarKhadija.Application.Outbox;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Does what an <see cref="IOutboxEvent"/> promised. It runs at least once: a server that dies between sending and noting
/// it sends again, so a repeated message must be recognisable.
/// </summary>
public interface IOutboxHandler
{
    /// <summary>The <see cref="IOutboxEvent.Type"/> it is for. Each type has one handler.</summary>
    string Type { get; }

    /// <summary>
    /// Runs outside a transaction. After a failure it is called again later, see <see cref="OutboxRetries"/>, or after the
    /// <see cref="Error.RetryAfter"/> of its error.
    /// </summary>
    Task<Result<Unit>> HandleAsync(string payload, CancellationToken cancellationToken);

    /// <summary>It failed for a day, and nothing calls it again.</summary>
    Task GiveUpAsync(string payload, CancellationToken cancellationToken);
}

/// <summary>A handler that gets its event instead of the text it was saved as.</summary>
public abstract class OutboxHandler<TEvent> : IOutboxHandler
    where TEvent : IOutboxEvent
{
    public string Type => TEvent.Type;

    public Task<Result<Unit>> HandleAsync(string payload, CancellationToken cancellationToken) =>
        HandleAsync(OutboxPayload.Read<TEvent>(payload), cancellationToken);

    public Task GiveUpAsync(string payload, CancellationToken cancellationToken) =>
        GiveUpAsync(OutboxPayload.Read<TEvent>(payload), cancellationToken);

    protected abstract Task<Result<Unit>> HandleAsync(TEvent happened, CancellationToken cancellationToken);

    protected abstract Task GiveUpAsync(TEvent happened, CancellationToken cancellationToken);
}
