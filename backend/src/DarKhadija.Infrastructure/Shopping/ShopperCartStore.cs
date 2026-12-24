using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;

namespace DarKhadija.Infrastructure.Shopping;

/// <summary>A guest's bag is in Redis and a customer's in the database.</summary>
internal sealed class ShopperCartStore(RedisCartStore guests, SqlCartStore customers) : ICartStore
{
    private ICartStore For(ShopperId shopper) => shopper.CustomerId.HasValue ? customers : guests;

    public Task<StoredCart> ReadAsync(ShopperId shopper, CancellationToken cancellationToken) =>
        For(shopper).ReadAsync(shopper, cancellationToken);

    public Task<CartLine?> FindAsync(ShopperId shopper, int variantId, CancellationToken cancellationToken) =>
        For(shopper).FindAsync(shopper, variantId, cancellationToken);

    public Task<CartSave> SaveAsync(ShopperId shopper, CartLine line, int expectedQuantity, CancellationToken cancellationToken) =>
        For(shopper).SaveAsync(shopper, line, expectedQuantity, cancellationToken);

    public Task RemoveAsync(ShopperId shopper, IReadOnlyCollection<int> variantIds, CancellationToken cancellationToken) =>
        For(shopper).RemoveAsync(shopper, variantIds, cancellationToken);

    public Task SaveCouponAsync(ShopperId shopper, string? code, CancellationToken cancellationToken) =>
        For(shopper).SaveCouponAsync(shopper, code, cancellationToken);

    public Task KeepAsync(ShopperId shopper, CancellationToken cancellationToken) =>
        For(shopper).KeepAsync(shopper, cancellationToken);
}
