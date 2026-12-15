namespace DarKhadija.Domain.Common;

/// <summary>Something with an identity: equal when both type and id match.</summary>
public abstract class Entity<TId> : IEquatable<Entity<TId>>
    where TId : struct, IEquatable<TId>
{
    protected Entity()
    {
    }

    protected Entity(TId id) => Id = id;

    public TId Id { get; private set; }

    private bool IsSaved => !Id.Equals(default);

    public static bool operator ==(Entity<TId>? left, Entity<TId>? right) => Equals(left, right);

    public static bool operator !=(Entity<TId>? left, Entity<TId>? right) => !Equals(left, right);

    public bool Equals(Entity<TId>? other) =>
        ReferenceEquals(this, other)
        || (other is not null && GetType() == other.GetType() && IsSaved && Id.Equals(other.Id));

    public override bool Equals(object? obj) => Equals(obj as Entity<TId>);

    public override int GetHashCode() => IsSaved ? HashCode.Combine(GetType(), Id) : base.GetHashCode();
}
