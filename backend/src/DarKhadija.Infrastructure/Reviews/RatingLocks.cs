using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Reviews;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Reviews;

internal sealed class RatingLocks(AppDbContext db) : IRatingLocks
{
    // FORCESEEK: a scan of a small table would lock every product in it.
    public async Task<IReadOnlyList<ProductRating>> LockAsync(
        IReadOnlyCollection<int> productIds, CancellationToken cancellationToken) => await db.ProductRatings
        .FromSql($"SELECT * FROM ProductRatings WITH (UPDLOCK, ROWLOCK, FORCESEEK)")
        .Where(rating => productIds.Contains(rating.ProductId))
        .OrderBy(rating => rating.ProductId)
        .ToListAsync(cancellationToken);
}
