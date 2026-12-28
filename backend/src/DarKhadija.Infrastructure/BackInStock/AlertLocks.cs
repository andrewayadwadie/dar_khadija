using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.BackInStock;

/// <summary>FORCESEEK in both: a scan of a small table would hold the alerts of everybody.</summary>
internal sealed class AlertLocks(AppDbContext db) : IAlertLocks
{
    /// <summary>HOLDLOCK also holds the place where the next alert of this number would stand.</summary>
    public async Task<IReadOnlyList<BackInStockAlert>> HoldAsync(PhoneNumber phone, CancellationToken cancellationToken)
    {
        var alerts = await db.BackInStockAlerts
            .FromSql($"SELECT * FROM BackInStockAlerts WITH (UPDLOCK, HOLDLOCK, FORCESEEK)").AsNoTracking()
            .Where(alert => alert.Phone == phone)
            .ToListAsync(cancellationToken);
        return alerts.FindAll(alert => BackInStockAlert.WaitingStates.Contains(alert.State));
    }

    /// <summary>
    /// READPAST leaves out what another server is taking; READCOMMITTEDLOCK is what it needs in a database with snapshot reads.
    /// </summary>
    public async Task<IReadOnlyList<int>> TakeOpenAsync(IReadOnlyCollection<int> ids, CancellationToken cancellationToken) =>
        await db.BackInStockAlerts
            .FromSql($"SELECT * FROM BackInStockAlerts WITH (READCOMMITTEDLOCK, UPDLOCK, ROWLOCK, READPAST, FORCESEEK)").AsNoTracking()
            .Where(alert => ids.Contains(alert.Id) && alert.State == AlertState.Open)
            .Select(alert => alert.Id)
            .ToListAsync(cancellationToken);
}
