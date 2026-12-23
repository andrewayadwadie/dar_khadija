using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;

namespace DarKhadija.Infrastructure.Shopping;

/// <summary>A guest's favourites are in Redis and a customer's in the database.</summary>
internal sealed class ShopperFavoritesStore(RedisFavoritesStore guests, SqlFavoritesStore customers) : IFavoritesStore
{
    private IFavoritesStore For(ShopperId shopper) => shopper.CustomerId.HasValue ? customers : guests;

    public Task<IReadOnlyList<int>> ReadAsync(ShopperId shopper, CancellationToken cancellationToken) =>
        For(shopper).ReadAsync(shopper, cancellationToken);

    public Task<bool> SaveAsync(ShopperId shopper, IReadOnlyList<int> newestFirst, DateTime savedAt, CancellationToken cancellationToken) =>
        For(shopper).SaveAsync(shopper, newestFirst, savedAt, cancellationToken);

    public Task RemoveAsync(ShopperId shopper, int productId, CancellationToken cancellationToken) =>
        For(shopper).RemoveAsync(shopper, productId, cancellationToken);

    public Task KeepAsync(ShopperId shopper, CancellationToken cancellationToken) =>
        For(shopper).KeepAsync(shopper, cancellationToken);
}
