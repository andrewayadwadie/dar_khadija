using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Settings;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Settings;

/// <summary>
/// Locks first and reads second. One FromSql would do both, but there EF Core looks for a LocalizedText under
/// its default column names (Address_Ar) and not under ours (AddressAr).
/// </summary>
internal sealed class SettingsLock(AppDbContext db) : ISettingsLock
{
    public async Task<SiteSettings> LockAsync(CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlAsync(
            $"SELECT Id FROM SiteSettings WITH (UPDLOCK, ROWLOCK) WHERE Id = {SiteSettings.SingleId}", cancellationToken);
        return await db.SiteSettings.SingleAsync(cancellationToken);
    }
}
