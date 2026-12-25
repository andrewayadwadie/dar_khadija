using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>For races: a test holds a row, waits until every request stands in front of it, and lets go.</summary>
internal static class RowWaits
{
    /// <summary>How many requests to this database wait for a row that another one holds.</summary>
    public static Task<int> CountAsync(AppDbContext db) => db.Database.SqlQuery<int>(
        $"SELECT COUNT(*) AS Value FROM sys.dm_exec_requests WHERE blocking_session_id <> 0 AND database_id = DB_ID()")
        .SingleAsync(TestContext.Current.CancellationToken);
}
