using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace DarKhadija.Infrastructure.Persistence.Interceptors;

/// <summary>Turns deleting an <see cref="ISoftDelete"/> row into an update.</summary>
internal sealed class SoftDeleteInterceptor : SaveChangesInterceptor
{
    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        Apply(eventData.Context);
        return result;
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        Apply(eventData.Context);
        return ValueTask.FromResult(result);
    }

    private static void Apply(DbContext? context)
    {
        var deleted = context?.ChangeTracker.Entries<ISoftDelete>().Where(entry => entry.State == EntityState.Deleted);
        foreach (EntityEntry entry in deleted?.ToList() ?? [])
        {
            entry.State = EntityState.Unchanged;
            entry.Property(nameof(ISoftDelete.IsDeleted)).CurrentValue = true;
        }
    }
}
