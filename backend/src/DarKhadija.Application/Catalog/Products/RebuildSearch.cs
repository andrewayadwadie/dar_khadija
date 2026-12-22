using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog.Products;

/// <summary>
/// Rebuilds what the next products after <paramref name="AfterId"/> are found by. One batch is one transaction,
/// so a large catalogue is never held in memory or locked as a whole.
/// </summary>
public sealed record RebuildSearchBatch(int AfterId) : ICommand<RebuiltSearchBatch>, IPublicCatalogChange
{
    internal const int Size = 200;
}

/// <param name="LastId">Where the next batch starts.</param>
public sealed record RebuiltSearchBatch(int Count, int LastId);

internal sealed class RebuildSearchBatchHandler(IAppDbContext db) : ICommandHandler<RebuildSearchBatch, RebuiltSearchBatch>
{
    public async Task<Result<RebuiltSearchBatch>> HandleAsync(RebuildSearchBatch command, CancellationToken cancellationToken)
    {
        var products = await ProductSearch.WithNames(db)
            .Where(product => product.Id > command.AfterId)
            .OrderBy(product => product.Id)
            .Take(RebuildSearchBatch.Size)
            .ToListAsync(cancellationToken);
        await ProductSearch.RebuildAsync(db, products, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return new RebuiltSearchBatch(products.Count, products.Count == 0 ? command.AfterId : products[^1].Id);
    }
}

public static class SearchRebuild
{
    /// <summary>Every product, batch after batch. Returns how many; running it again changes nothing.</summary>
    public static async Task<Result<int>> RebuildSearchAsync(this IDispatcher dispatcher, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(dispatcher);
        var total = 0;
        var lastId = 0;
        while (true)
        {
            var batch = await dispatcher.SendAsync(new RebuildSearchBatch(lastId), cancellationToken);
            if (batch.IsFailure)
            {
                return batch.Error;
            }

            total += batch.Value.Count;
            lastId = batch.Value.LastId;
            if (batch.Value.Count < RebuildSearchBatch.Size)
            {
                return total;
            }
        }
    }
}
