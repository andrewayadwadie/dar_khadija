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
}
