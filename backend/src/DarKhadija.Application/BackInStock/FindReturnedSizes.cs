using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.BackInStock;

/// <summary>The size of this alert can be bought again, and she is to be told. Handled by <see cref="SendBackInStock"/>.</summary>
public sealed record SizeIsBack(int AlertId) : IOutboxEvent
{
    public static string Type => "back-in-stock.size-is-back";

    /// <summary>Hundreds may wait for one size, and an order must not wait for them.</summary>
    public static OutboxLane Lane => OutboxLane.Bulk;
}

/// <summary>
/// Looks which sizes somebody waits for can be bought again, and promises the messages (016, FR-002). Everybody who asked is
/// told, also when there are fewer pieces: the text promises none. Returns how many, so the caller repeats it while that is
/// <see cref="BatchSize"/>.
/// </summary>
public sealed record FindReturnedSizes : ICommand<int>
{
    public const int BatchSize = 500;
}

internal sealed class FindReturnedSizesHandler(IAppDbContext db, IAlertLocks locks, IOutbox outbox, IClock clock)
    : ICommandHandler<FindReturnedSizes, int>
{
    public async Task<Result<int>> HandleAsync(FindReturnedSizes command, CancellationToken cancellationToken)
    {
        var sellable = db.VariantsSellableNow();
        var found = await db.BackInStockAlerts
            .Where(alert => alert.State == AlertState.Open && sellable.Contains(alert.VariantId))
            .OrderBy(alert => alert.Id).Take(FindReturnedSizes.BatchSize).Select(alert => alert.Id)
            .ToListAsync(cancellationToken);
        if (found.Count == 0)
        {
            return 0;
        }

        var taken = await locks.TakeOpenAsync(found, cancellationToken);
        await db.BackInStockAlerts.Where(alert => taken.Contains(alert.Id)).NoteAsync(AlertEvent.Found, clock.UtcNow, cancellationToken);
        foreach (var id in taken)
        {
            outbox.Add(new SizeIsBack(id));
        }

        await db.SaveChangesAsync(cancellationToken);
        return taken.Count;
    }
}
