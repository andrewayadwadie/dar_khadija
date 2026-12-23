using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Catalog;

internal sealed class VariantLock(AppDbContext db) : IVariantLock
{
    public Task<ProductVariant?> LockAsync(int variantId, CancellationToken cancellationToken) => db.ProductVariants
        .FromSql($"SELECT * FROM ProductVariants WITH (UPDLOCK, ROWLOCK) WHERE Id = {variantId}")
        .SingleOrDefaultAsync(cancellationToken);

    // FORCESEEK: a scan of a small table would lock every variant in it.
    public async Task<IReadOnlyList<ProductVariant>> LockAsync(
        IReadOnlyCollection<int> variantIds, CancellationToken cancellationToken) => await db.ProductVariants
        .FromSql($"SELECT * FROM ProductVariants WITH (UPDLOCK, ROWLOCK, FORCESEEK)")
        .Where(variant => variantIds.Contains(variant.Id))
        .OrderBy(variant => variant.Id)
        .ToListAsync(cancellationToken);
}
