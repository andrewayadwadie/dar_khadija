using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Search;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Search;

/// <summary>
/// Deletes up to one batch of search logs older than 12 months (008 FR-009). Returns how many, so the caller
/// repeats it until nothing is left.
/// </summary>
public sealed record DeleteOldSearchLogs(int BatchSize) : ICommand<int>;

internal sealed class DeleteOldSearchLogsHandler(IAppDbContext db, IClock clock) : ICommandHandler<DeleteOldSearchLogs, int>
{
    public async Task<Result<int>> HandleAsync(DeleteOldSearchLogs command, CancellationToken cancellationToken)
    {
        var oldest = clock.UtcNow.AddMonths(-SearchLog.RetentionMonths);
        return await db.SearchLogs.Where(log => log.CreatedAt < oldest)
            .OrderBy(log => log.CreatedAt).Take(command.BatchSize)
            .ExecuteDeleteAsync(cancellationToken);
    }
}
