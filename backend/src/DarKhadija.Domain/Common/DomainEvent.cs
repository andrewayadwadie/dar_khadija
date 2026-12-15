namespace DarKhadija.Domain.Common;

/// <summary>Something that happened in the domain, at a UTC time.</summary>
public abstract record DomainEvent(DateTime OccurredAt);
