using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Shopping;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Shopping;

/// <summary>Customers' favourites. A save holds the customer's row, so two devices never pass the limit together.</summary>
internal sealed class SqlFavoritesStore(AppDbContext db, ICustomerLocks locks) : IFavoritesStore
{
    public async Task<IReadOnlyList<int>> ReadAsync(ShopperId shopper, CancellationToken cancellationToken) =>
        await SavedBy(IdOf(shopper))
            .OrderByDescending(favorite => favorite.CreatedAt).ThenByDescending(favorite => favorite.ProductId)
            .Select(favorite => favorite.ProductId)
            .ToListAsync(cancellationToken);

    public async Task<bool> SaveAsync(
        ShopperId shopper, IReadOnlyList<int> newestFirst, DateTime savedAt, CancellationToken cancellationToken)
    {
        var customerId = IdOf(shopper);
        var allFit = await db.ExecuteInTransactionAsync<bool>(async token =>
        {
            if (await locks.LockAsync(customerId, token) is not { MaySignIn: true })
            {
                return true; // She deleted the account a moment ago: nothing of her may come back.
            }

            var held = await ReadAsync(shopper, token);
            var merged = ListMerge.Favorites(held, newestFirst);

            // Products saved together get times one tick apart, to keep their order.
            db.AddRange(merged.Items.Skip(held.Count)
                .Select((product, index) => new Favorite(customerId, product, savedAt.AddTicks(-index))));
            await db.SaveChangesAsync(token);
            return !merged.IsFull;
        }, cancellationToken);
        return allFit.Value;
    }

    public Task RemoveAsync(ShopperId shopper, int productId, CancellationToken cancellationToken) =>
        SavedBy(IdOf(shopper)).Where(favorite => favorite.ProductId == productId).ExecuteDeleteAsync(cancellationToken);

    /// <summary>Hers do not expire.</summary>
    public Task KeepAsync(ShopperId shopper, CancellationToken cancellationToken) => Task.CompletedTask;

    private static int IdOf(ShopperId shopper) =>
        shopper.CustomerId ?? throw new ArgumentException("A guest's favourites are not in the database.", nameof(shopper));

    private IQueryable<Favorite> SavedBy(int customerId) =>
        db.Set<Favorite>().Where(favorite => favorite.CustomerId == customerId);
}
