using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.Data.SqlClient;
using Testcontainers.MsSql;
using Testcontainers.Redis;

[assembly: AssemblyFixture(typeof(Backing))]

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>
/// One SQL Server and one Redis container for the whole run. To use servers that are already running,
/// set TEST_SQL_CONNECTION and TEST_REDIS_CONNECTION. SQL_EDITION=Express runs the tests on the edition of the live
/// server (016), which uses at most 4 cores and 1,410 MB for its pages.
/// </summary>
public sealed class Backing : IAsyncLifetime
{
    private readonly string? _externalSql = Environment.GetEnvironmentVariable("TEST_SQL_CONNECTION");
    private readonly string? _edition = Environment.GetEnvironmentVariable("SQL_EDITION");
    private readonly string? _externalRedis = Environment.GetEnvironmentVariable("TEST_REDIS_CONNECTION");
    private MsSqlContainer? _sql;
    private RedisContainer? _redis;

    /// <summary>Nothing listens here, so connecting fails at once.</summary>
    public const string DeadSql = "Server=127.0.0.1,1;Database=None;User Id=sa;Password=x;TrustServerCertificate=True;Connect Timeout=2";

    public const string DeadRedis = "127.0.0.1:1,connectTimeout=500";

    public string Redis => _externalRedis ?? _redis!.GetConnectionString();

    private string Sql => _externalSql ?? _sql!.GetConnectionString();

    public async ValueTask InitializeAsync()
    {
        if (_externalSql is null)
        {
            var sql = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2025-latest");
            _sql = (_edition is null ? sql : sql.WithEnvironment("MSSQL_PID", _edition).WithEnvironment("MSSQL_MEMORY_LIMIT_MB", "3072")).Build();
            await _sql.StartAsync();
        }

        if (_edition is not null)
        {
            await CheckEditionAsync(_edition);
        }

        if (_externalRedis is null)
        {
            _redis = new RedisBuilder("redis:8-alpine").Build();
            await _redis.StartAsync();
        }
    }

    public async ValueTask DisposeAsync()
    {
        if (_sql is not null)
        {
            await _sql.DisposeAsync();
        }

        if (_redis is not null)
        {
            await _redis.DisposeAsync();
        }
    }

    /// <summary>A wrong name would quietly start another edition, and times measured on it would say nothing.</summary>
    private async Task CheckEditionAsync(string wanted)
    {
        await using var connection = new SqlConnection(Sql);
        await connection.OpenAsync();
        await using var ask = new SqlCommand("SELECT CAST(SERVERPROPERTY('Edition') AS nvarchar(128))", connection);
        var edition = (string)(await ask.ExecuteScalarAsync())!;
        if (!edition.StartsWith(wanted, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException($"SQL_EDITION is {wanted}, but the server is {edition}.");
        }
    }

    /// <summary>A database name nobody else uses; migrations or EnsureCreated create it.</summary>
    public TestDatabase NewDatabase() => new(new SqlConnectionStringBuilder(Sql)
    {
        InitialCatalog = $"test_{Guid.NewGuid():N}",
        TrustServerCertificate = true,
    });
}

public sealed class TestDatabase(SqlConnectionStringBuilder builder) : IAsyncDisposable
{
    public string ConnectionString => builder.ConnectionString;

    public string DataSource => builder.DataSource;

    /// <summary>The same database through another address.</summary>
    public string Through(string dataSource, int connectTimeout = 5) =>
        new SqlConnectionStringBuilder(ConnectionString) { DataSource = dataSource, ConnectTimeout = connectTimeout }.ConnectionString;

    public async ValueTask DisposeAsync()
    {
        SqlConnection.ClearAllPools();
        var master = new SqlConnectionStringBuilder(ConnectionString) { InitialCatalog = "master" };
        await using var connection = new SqlConnection(master.ConnectionString);
        await connection.OpenAsync();

        // The name is generated above, never user input.
#pragma warning disable CA2100
        await using var drop = new SqlCommand(
            $"IF DB_ID('{builder.InitialCatalog}') IS NOT NULL BEGIN ALTER DATABASE [{builder.InitialCatalog}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{builder.InitialCatalog}]; END",
            connection);
#pragma warning restore CA2100
        await drop.ExecuteNonQueryAsync();
    }
}
