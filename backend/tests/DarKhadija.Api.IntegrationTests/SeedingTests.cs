using System.Collections.Concurrent;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Infrastructure.Persistence;
using DarKhadija.Infrastructure.Persistence.Seeding;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests;

public sealed class SeedingTests(Backing backing)
{
    private static readonly TimeSpan Patience = TimeSpan.FromMinutes(2);

    [Fact]
    public async Task Runs_seeders_from_lowest_to_highest_order()
    {
        await using var database = backing.NewDatabase();

        Assert.Equal(["first", "second"], await StartAndSeedAsync(database.ConnectionString));
    }

    [Fact]
    public async Task Second_run_adds_nothing_and_keeps_edited_rows()
    {
        await using var database = backing.NewDatabase();

        await StartAndSeedAsync(database.ConnectionString);
        await ExecuteAsync(database, "UPDATE Things SET Name = N'edited' WHERE [Key] = 'a'");
        await StartAndSeedAsync(database.ConnectionString);

        Assert.Equal(1, await ExecuteAsync(database, "SELECT COUNT(*) FROM Things"));
        Assert.Equal("edited", await ExecuteAsync(database, "SELECT Name FROM Things"));
    }

    [Fact]
    public async Task Waits_for_a_database_that_is_not_reachable_yet()
    {
        await using var database = backing.NewDatabase();
        using var address = new TcpForwarder(database.DataSource);
        var log = new Log();
        await using var api = CreateApi(database.Through($"127.0.0.1,{address.Port}"), log);
        using var client = api.CreateClient();

        var ping = await client.GetAsync(new Uri("/api/v1/ping", UriKind.Relative), TestContext.Current.CancellationToken);
        Assert.True(ping.IsSuccessStatusCode);
        await Task.Delay(TimeSpan.FromSeconds(1), TestContext.Current.CancellationToken);
        Assert.Empty(log.Entries);

        address.Open();

        await Eventually.TrueAsync(() => Task.FromResult(log.Entries.Count == 2), Patience);
    }

    [Fact]
    public async Task Never_runs_in_production()
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
        {
            EnvironmentName = Environments.Production,
        };

        Assert.DoesNotContain(api.Services.GetServices<IHostedService>(), service => service is DatabaseInitializer);
    }

    private async Task<string[]> StartAndSeedAsync(string sql)
    {
        var log = new Log();
        await using var api = CreateApi(sql, log);
        using var client = api.CreateClient();
        await Eventually.TrueAsync(() => Task.FromResult(log.Entries.Count == 2), Patience);
        return [.. log.Entries];
    }

    private ApiFactory CreateApi(string sql, Log log) => new(sql, backing.Redis)
    {
        TestServices = services => services
            .AddSingleton(log)
            // Registered in the wrong order on purpose.
            .AddScoped<IDataSeeder, SecondSeeder>()
            .AddScoped<IDataSeeder, FirstSeeder>(),
    };

    private static async Task<object?> ExecuteAsync(TestDatabase database, string sql)
    {
        await using var connection = new SqlConnection(database.ConnectionString);
        await connection.OpenAsync(TestContext.Current.CancellationToken);
#pragma warning disable CA2100 // Constant text from this file.
        await using var command = new SqlCommand(sql, connection);
#pragma warning restore CA2100
        return await command.ExecuteScalarAsync(TestContext.Current.CancellationToken);
    }

    private sealed class Log
    {
        public ConcurrentQueue<string> Entries { get; } = new();
    }

    private sealed class FirstSeeder(AppDbContext db, Log log) : IDataSeeder
    {
        public int Order => 1;

        public async Task SeedAsync(CancellationToken cancellationToken)
        {
            await db.Database.ExecuteSqlAsync(
                $"""
                IF OBJECT_ID('Things') IS NULL CREATE TABLE Things ([Key] varchar(10) NOT NULL, Name nvarchar(50) NOT NULL);
                """, cancellationToken);
            await db.Database.ExecuteSqlAsync(
                $"IF NOT EXISTS (SELECT 1 FROM Things WHERE [Key] = 'a') INSERT INTO Things VALUES ('a', N'seeded');",
                cancellationToken);
            log.Entries.Enqueue("first");
        }
    }

    private sealed class SecondSeeder(Log log) : IDataSeeder
    {
        public int Order => 2;

        public Task SeedAsync(CancellationToken cancellationToken)
        {
            log.Entries.Enqueue("second");
            return Task.CompletedTask;
        }
    }
}
