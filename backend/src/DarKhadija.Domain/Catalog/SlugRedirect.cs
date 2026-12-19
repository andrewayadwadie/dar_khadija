using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Catalog;

/// <summary>What a slug belongs to. Slugs are unique per owner type, so a category and a product may share one.</summary>
public enum SlugOwner
{
    Category = 1,
    Product = 2,
}

/// <summary>
/// A slug something used to have (FR-011). It leads to the owner, not to its next slug, so following one old
/// address always lands on the newest slug in one step.
/// </summary>
public sealed class SlugRedirect : AuditableEntity<int>
{
    private SlugRedirect()
    {
    }

    private SlugRedirect(SlugOwner owner, int entityId, Slug oldSlug)
    {
        Owner = owner;
        EntityId = entityId;
        OldSlug = oldSlug;
    }

    public SlugOwner Owner { get; private set; }

    public int EntityId { get; private set; }

    public Slug OldSlug { get; private set; } = null!;

    public static SlugRedirect For(SlugOwner owner, int entityId, Slug oldSlug)
    {
        ArgumentNullException.ThrowIfNull(oldSlug);
        ArgumentOutOfRangeException.ThrowIfLessThan(entityId, 1);
        return new SlugRedirect(owner, entityId, oldSlug);
    }
}
