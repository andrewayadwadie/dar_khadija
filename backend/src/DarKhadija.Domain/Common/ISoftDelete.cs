namespace DarKhadija.Domain.Common;

/// <summary>Deleting marks the row instead of removing it; queries hide it by default.</summary>
public interface ISoftDelete
{
    bool IsDeleted { get; }
}
