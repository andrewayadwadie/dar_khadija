using DarKhadija.Domain.Shopping;

namespace DarKhadija.Application.Abstractions;

/// <summary>A shopper's favourite products, kept as long as her bag (<see cref="ICartStore"/>).</summary>
public interface IFavoritesStore
{
    /// <summary>Newest first, with products that are hidden now.</summary>
    Task<IReadOnlyList<int>> ReadAsync(ShopperId shopper, CancellationToken cancellationToken);

    /// <summary>
    /// Saves the products that are not saved yet, the newest first, for as long as there is room; the others
    /// keep their place. False when one did not fit.
    /// </summary>
    Task<bool> SaveAsync(
        ShopperId shopper, IReadOnlyList<int> newestFirst, DateTime savedAt, CancellationToken cancellationToken);

    Task RemoveAsync(ShopperId shopper, int productId, CancellationToken cancellationToken);

    Task KeepAsync(ShopperId shopper, CancellationToken cancellationToken);
}
