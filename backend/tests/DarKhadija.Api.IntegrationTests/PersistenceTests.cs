using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests;

public sealed class PersistenceTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeClock _clock = new();
    private TestDatabase _database = null!;
    private ServiceProvider _provider = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _database = backing.NewDatabase();
        _provider = CreateProvider(_database.ConnectionString);
        await WithDbAsync(db => db.Database.EnsureCreatedAsync(Token));
    }

    public async ValueTask DisposeAsync()
    {
        await _provider.DisposeAsync();
        await _database.DisposeAsync();
    }

    [Fact]
    public async Task Values_come_back_as_they_were_saved()
    {
        await AddGownAsync();

        var gown = await WithDbAsync(db => db.Gowns.SingleAsync(Token));

        Assert.Equal("فستان", gown.Name.Ar);
        Assert.Equal("Gown", gown.Name.En);
        Assert.Equal(1295.50m, gown.Price.Amount);
        Assert.Equal("gown", gown.Slug.Value);
        Assert.Equal("+201012345678", gown.Contact!.Value);
    }

    [Fact]
    public async Task Columns_follow_the_data_model()
    {
        var columns = await WithDbAsync(db => db.Database.SqlQuery<string>(
            $"""
            SELECT CONCAT(c.name, ' ', t.name, '(', c.max_length, ',', c.precision, ',', c.scale, ')') AS Value
            FROM sys.columns c JOIN sys.types t ON t.user_type_id = c.user_type_id
            WHERE c.object_id = OBJECT_ID('Gowns')
            """).ToListAsync(Token));

        Assert.Contains(columns, column => column.StartsWith("NameAr nvarchar", StringComparison.Ordinal));
        Assert.Contains(columns, column => column.StartsWith("NameEn nvarchar", StringComparison.Ordinal));
        Assert.Contains("Price decimal(9,18,2)", columns);
        Assert.Contains("Contact varchar(16,0,0)", columns);
        Assert.Contains("Slug varchar(200,0,0)", columns);
        Assert.Contains(columns, column => column.StartsWith("CreatedAt datetime2", StringComparison.Ordinal));
        Assert.Contains(columns, column => column.StartsWith("RowVersion timestamp", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Times_are_utc_and_only_the_update_time_changes()
    {
        var created = _clock.UtcNow;
        await AddGownAsync();
        _clock.UtcNow = created.AddHours(1);
        await WithDbAsync(async db =>
        {
            (await db.Gowns.SingleAsync(Token)).Price = Money.Create(10).Value;
            return await db.SaveChangesAsync(Token);
        });

        var gown = await WithDbAsync(db => db.Gowns.SingleAsync(Token));

        Assert.Equal(created, gown.CreatedAt);
        Assert.Equal(created.AddHours(1), gown.UpdatedAt);
        Assert.Equal(DateTimeKind.Utc, gown.CreatedAt.Kind);
        Assert.Equal(DateTimeKind.Utc, gown.UpdatedAt.Kind);
    }

    [Fact]
    public async Task Deleted_rows_are_kept_but_hidden()
    {
        await AddGownAsync();
        _clock.UtcNow = _clock.UtcNow.AddHours(1);
        await WithDbAsync(async db =>
        {
            db.Remove(await db.Gowns.SingleAsync(Token));
            return await db.SaveChangesAsync(Token);
        });

        Assert.False(await WithDbAsync(db => db.Gowns.AnyAsync(Token)));
        var hidden = await WithDbAsync(db => db.Gowns.IgnoreQueryFilters().SingleAsync(Token));
        Assert.True(hidden.IsDeleted);
        Assert.Equal(_clock.UtcNow, hidden.UpdatedAt);
        Assert.Equal("فستان", hidden.Name.Ar);
    }

    [Fact]
    public async Task Edit_conflict_returns_a_failed_result_and_keeps_the_first_edit()
    {
        await AddGownAsync();

        var result = await SendAsync(new ChangePrice(20, ConflictWith: 30));

        Assert.Equal("CONCURRENCY_CONFLICT", result.Error.Code);
        Assert.Equal(ErrorType.Conflict, result.Error.Type);
        Assert.Equal(30, (await WithDbAsync(db => db.Gowns.SingleAsync(Token))).Price.Amount);
    }

    [Fact]
    public async Task Successful_command_is_committed()
    {
        await AddGownAsync();

        Assert.True((await SendAsync(new ChangePrice(20))).IsSuccess);

        Assert.Equal(20, (await WithDbAsync(db => db.Gowns.SingleAsync(Token))).Price.Amount);
    }

    [Fact]
    public async Task Failed_command_is_rolled_back_even_after_saving()
    {
        await AddGownAsync();

        Assert.True((await SendAsync(new ChangePrice(20, FailAfterSaving: true))).IsFailure);

        Assert.Equal(1295.50m, (await WithDbAsync(db => db.Gowns.SingleAsync(Token))).Price.Amount);
    }

    [Fact]
    public async Task Unreachable_database_is_reported_as_unavailable()
    {
        await using var provider = CreateProvider(Backing.DeadSql);
        await using var scope = provider.CreateAsyncScope();

        var result = await scope.ServiceProvider.GetRequiredService<IDispatcher>().SendAsync(new ChangePrice(20), Token);

        Assert.Equal("SERVICE_UNAVAILABLE", result.Error.Code);
        Assert.Equal(ErrorType.Unavailable, result.Error.Type);
    }

    /// <summary>Fails when an entity changed without a migration.</summary>
    [Fact]
    public async Task Migrations_match_the_model()
    {
        await using var scope = _provider.CreateAsyncScope();

        Assert.False(scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.HasPendingModelChanges());
    }

    private ServiceProvider CreateProvider(string sql)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Database"] = sql,
                ["ConnectionStrings:Redis"] = backing.Redis,
            })
            .Build();

        return new ServiceCollection()
            .AddSingleton<IConfiguration>(configuration)
            .AddLogging()
            .AddApplication(typeof(PersistenceTests).Assembly)
            .AddInfrastructure()
            .AddSingleton<IClock>(_clock)
            .AddDbContext<TestDbContext>((services, options) => options.UseAppDatabase(services))
            .AddScoped<IAppDbContext>(services => services.GetRequiredService<TestDbContext>())
            .BuildServiceProvider();
    }

    private Task<int> AddGownAsync() => WithDbAsync(db =>
    {
        db.Add(new Gown
        {
            Name = LocalizedText.Create("فستان", "Gown", 100).Value,
            Price = Money.Create(1295.50m).Value,
            Slug = Slug.Create("gown").Value,
            Contact = PhoneNumber.Create("01012345678").Value,
        });
        return db.SaveChangesAsync(Token);
    });

    private async Task<T> WithDbAsync<T>(Func<TestDbContext, Task<T>> use)
    {
        await using var scope = _provider.CreateAsyncScope();
        return await use(scope.ServiceProvider.GetRequiredService<TestDbContext>());
    }

    private async Task<Result<int>> SendAsync(ChangePrice command)
    {
        await using var scope = _provider.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IDispatcher>().SendAsync(command, Token);
    }

    public sealed record ChangePrice(decimal Price, decimal? ConflictWith = null, bool FailAfterSaving = false) : ICommand<int>;

    public sealed class ChangePriceHandler(TestDbContext db, IServiceScopeFactory scopes) : ICommandHandler<ChangePrice, int>
    {
        public async Task<Result<int>> HandleAsync(ChangePrice command, CancellationToken cancellationToken)
        {
            var gown = await db.Gowns.SingleAsync(cancellationToken);
            if (command.ConflictWith is { } other)
            {
                // Another admin saves first, through their own connection.
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<TestDbContext>().Gowns.ExecuteUpdateAsync(
                    set => set.SetProperty(row => row.Price, Money.Create(other).Value), cancellationToken);
            }

            gown.Price = Money.Create(command.Price).Value;
            await db.SaveChangesAsync(cancellationToken);

            return command.FailAfterSaving
                ? new Error("PRICE_REFUSED", "Refused after saving.", ErrorType.Conflict)
                : gown.Id;
        }
    }

    private sealed class FakeClock : IClock
    {
        public DateTime UtcNow { get; set; } = new(2026, 12, 15, 8, 30, 0, DateTimeKind.Utc);
    }
}
