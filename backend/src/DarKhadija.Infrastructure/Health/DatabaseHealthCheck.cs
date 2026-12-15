using DarKhadija.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace DarKhadija.Infrastructure.Health;

/// <summary>
/// Uses its own connection, because the driver's normal settings wait up to 15 seconds for a server
/// that has gone away, and some of those waits cannot be cancelled.
/// </summary>
internal sealed class DatabaseHealthCheck(AppDbContext db) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        var settings = new SqlConnectionStringBuilder(db.Database.GetConnectionString())
        {
            ConnectTimeout = 5,
            ConnectRetryCount = 0,
            PoolBlockingPeriod = PoolBlockingPeriod.NeverBlock, // Notice at once when it is back.
        };

        await SelectOneAsync(settings.ConnectionString, cancellationToken).WaitAsync(cancellationToken);
        return HealthCheckResult.Healthy();
    }

    private static async Task SelectOneAsync(string connectionString, CancellationToken cancellationToken)
    {
        await using var connection = new SqlConnection(connectionString);
        await connection.OpenAsync(cancellationToken);
        await using var command = new SqlCommand("SELECT 1", connection);
        await command.ExecuteScalarAsync(cancellationToken);
    }
}
