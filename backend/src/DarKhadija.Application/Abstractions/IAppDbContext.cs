using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Abstractions;

/// <summary>The database as use cases see it. Features add their tables here.</summary>
public interface IAppDbContext
{
    Task<int> SaveChangesAsync(CancellationToken cancellationToken);

    /// <summary>Commits when <paramref name="operation"/> succeeds; rolls back on a failed result or an exception.</summary>
    Task<Result<T>> ExecuteInTransactionAsync<T>(
        Func<CancellationToken, Task<Result<T>>> operation, CancellationToken cancellationToken);
}
