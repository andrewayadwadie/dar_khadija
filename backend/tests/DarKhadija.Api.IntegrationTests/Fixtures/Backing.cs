using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.Data.SqlClient;
using Testcontainers.MsSql;
using Testcontainers.Redis;

[assembly: AssemblyFixture(typeof(Backing))]

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>
/// One SQL Server and one Redis container for the whole run. To use servers that are already running,
/// set TEST_SQL_CONNECTION and TEST_REDIS_CONNECTION.
/// </summary>
public sealed class Backing : IAsyncLifetime
{
    private readonly string? _externalSql = Environment.GetEnvironmentVariable("TEST_SQL_CONNECTION");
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
            _sql = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2025-latest").Build();
            await _sql.StartAsync();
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
