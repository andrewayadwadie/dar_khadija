namespace DarKhadija.Domain.Common;

/// <summary>Both times are UTC and are set when saving, never by callers.</summary>
public interface IAuditable
{
    DateTime CreatedAt { get; }

    DateTime UpdatedAt { get; }
}

/// <inheritdoc cref="IAuditable"/>
public abstract class AuditableEntity<TId> : Entity<TId>, IAuditable
    where TId : struct, IEquatable<TId>
{
    protected AuditableEntity()
    {
    }

    protected AuditableEntity(TId id) : base(id)
    {
    }

    public DateTime CreatedAt { get; private set; }

    public DateTime UpdatedAt { get; private set; }
}
