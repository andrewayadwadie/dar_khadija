using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings;

/// <summary>Server command only: what still speaks against opening the shop. Empty when nothing does.</summary>
public sealed record CheckOpening : IQuery<IReadOnlyList<OpeningObstacle>>;

internal sealed class CheckOpeningHandler(IAppDbContext db, IShopConnections connections)
    : IQueryHandler<CheckOpening, IReadOnlyList<OpeningObstacle>>
{
    public async Task<Result<IReadOnlyList<OpeningObstacle>>> HandleAsync(CheckOpening query, CancellationToken cancellationToken)
    {
        var published = await db.ContentPages
            .Where(page => page.PublishedAt != null).Select(page => page.Key).ToListAsync(cancellationToken);
        return Result.Success(ShopOpening.ObstaclesOf(connections.SendsToMailbox, connections.KeepsPicturesOnServer, published));
    }
}
