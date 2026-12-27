using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.BackInStock;

/// <summary>
/// Deletes up to one batch of the alerts that are over (016, FR-002): open ones 6 months after she asked, the others 30 days
/// after their end. Returns how many, so the caller repeats it until nothing is left.
/// </summary>
public sealed record DeleteOldAlerts(int BatchSize) : ICommand<int>;

internal sealed class DeleteOldAlertsHandler(IAppDbContext db, IClock clock) : ICommandHandler<DeleteOldAlerts, int>
{
    public async Task<Result<int>> HandleAsync(DeleteOldAlerts command, CancellationToken cancellationToken) =>
        await db.BackInStockAlerts.WhichAreOver(clock.UtcNow)
            .OrderBy(alert => alert.Id).Take(command.BatchSize)
            .ExecuteDeleteAsync(cancellationToken);
}
