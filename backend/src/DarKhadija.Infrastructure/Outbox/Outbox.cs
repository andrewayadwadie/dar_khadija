using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Outbox;
using DarKhadija.Infrastructure.Persistence;

namespace DarKhadija.Infrastructure.Outbox;

internal sealed class Outbox(AppDbContext db, IClock clock) : IOutbox
{
    public void Add<TEvent>(TEvent happened)
        where TEvent : IOutboxEvent =>
        db.Set<OutboxMessage>().Add(new OutboxMessage(TEvent.Type, TEvent.Lane, OutboxPayload.Write(happened), clock.UtcNow));
}
