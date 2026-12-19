using DarKhadija.Domain.Catalog;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Reads a variant and holds its row until the transaction ends, so two stock adjustments made at the same
/// time are both counted (FR-009, SC-004).
/// </summary>
public interface IVariantLock
{
    Task<ProductVariant?> LockAsync(int variantId, CancellationToken cancellationToken);
}
