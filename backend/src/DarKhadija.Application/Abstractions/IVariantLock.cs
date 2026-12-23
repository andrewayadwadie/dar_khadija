using DarKhadija.Domain.Catalog;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Reads a variant and holds its row until the transaction ends, so two stock adjustments made at the same
/// time are both counted (FR-009, SC-004).
/// </summary>
public interface IVariantLock
{
    Task<ProductVariant?> LockAsync(int variantId, CancellationToken cancellationToken);

    /// <summary>
    /// Many at once, in the order of their ids, so two orders for the same pieces wait for each other instead of
    /// blocking each other. One that does not exist is missing from the answer.
    /// </summary>
    Task<IReadOnlyList<ProductVariant>> LockAsync(IReadOnlyCollection<int> variantIds, CancellationToken cancellationToken);
}
