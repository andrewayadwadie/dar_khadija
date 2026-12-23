using DarKhadija.Domain.Shopping;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// A shopper's bag as she left it. A guest's lives 30 days after the last write or <see cref="KeepAsync"/>, and
/// a write to either of her lists keeps both. A customer's stays, and is the same on all her devices.
/// </summary>
public interface ICartStore
{
    /// <summary>Newest line first.</summary>
    Task<IReadOnlyList<CartLine>> ReadAsync(ShopperId shopper, CancellationToken cancellationToken);

    Task<CartLine?> FindAsync(ShopperId shopper, int variantId, CancellationToken cancellationToken);

    /// <summary>
    /// Saves the line only while it still has <paramref name="expectedQuantity"/> pieces, 0 for a new line, so
    /// two writes at once never lose a piece.
    /// </summary>
    Task<CartSave> SaveAsync(ShopperId shopper, CartLine line, int expectedQuantity, CancellationToken cancellationToken);

    /// <summary>One or more lines at once. A missing one is fine.</summary>
    Task RemoveAsync(ShopperId shopper, IReadOnlyCollection<int> variantIds, CancellationToken cancellationToken);

    Task KeepAsync(ShopperId shopper, CancellationToken cancellationToken);
}

public enum CartSaveOutcome
{
    Saved,

    /// <summary>The line no longer has the expected quantity: read it again.</summary>
    Changed,

    /// <summary>The bag has no room for a new line.</summary>
    Full,
}

/// <param name="ItemsCount">The pieces of every line after the save; 0 unless it was saved.</param>
public readonly record struct CartSave(CartSaveOutcome Outcome, int ItemsCount);
