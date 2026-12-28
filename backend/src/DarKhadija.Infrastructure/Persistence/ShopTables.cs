using DarKhadija.Application.Abstractions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Persistence;

internal sealed class ShopTables(AppDbContext db) : IShopTables
{
    /// <summary>For each command of a migration. An index on a large table takes longer than a request may.</summary>
    private static readonly TimeSpan Timeout = TimeSpan.FromMinutes(10);

    public async Task<TablesUpdate> UpdateAsync(CancellationToken cancellationToken)
    {
        db.Database.SetCommandTimeout(Timeout);
        try
        {
            var missing = (await db.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();
            await db.Database.MigrateAsync(cancellationToken);
            return new TablesUpdate(missing, null);
        }
        catch (Exception exception) when (SqlErrorIn(exception) is { } error)
        {
            var failed = await FirstMissingAsync(cancellationToken) ?? "The database could not be read";
            return new TablesUpdate([], $"{failed}: error {error.Number} of SQL Server.");
        }
    }

    /// <returns>Null when the database did not even say which ones it has.</returns>
    private async Task<string?> FirstMissingAsync(CancellationToken cancellationToken)
    {
        try
        {
            return (await db.Database.GetPendingMigrationsAsync(cancellationToken)).FirstOrDefault();
        }
        catch (Exception exception) when (SqlErrorIn(exception) is not null)
        {
            return null;
        }
    }

    /// <summary>EF Core wraps it when it has tried several times.</summary>
    private static SqlException? SqlErrorIn(Exception exception) =>
        exception as SqlException ?? exception.InnerException as SqlException;
}
