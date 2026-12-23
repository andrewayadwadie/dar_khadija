using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Auditing;

public sealed class AuditCaptureTests(Backing backing) : IAsyncLifetime
{
    private const string Secret = "never-in-the-log";

    private readonly FakeClock _clock = new();
    private TestDatabase _database = null!;
    private ServiceProvider _provider = null!;
    private int _adminId;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _database = backing.NewDatabase();
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:Database"] = _database.ConnectionString,
            ["ConnectionStrings:Redis"] = backing.Redis,
        }).Build();
        _provider = new ServiceCollection()
            .AddSingleton<IConfiguration>(configuration)
            .AddLogging()
            .AddApplication()
            .AddInfrastructure()
            .AddSingleton<IClock>(_clock)
            .AddSingleton<ICurrentAdmin>(new FixedAdmin(() => _adminId))
            .AddDbContext<TestDbContext>((services, options) => options.UseAppDatabase(services))
            .BuildServiceProvider();

        await using var scope = _provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TestDbContext>();
        await db.Database.EnsureCreatedAsync(Token);
        var id = 0;
        await db.ExecuteInTransactionAsync<bool>(async _ =>
        {
            // The admin who acts below. Nobody is signed in yet.
            var admin = new AdminUser("owner@example.com", "Owner", AdminRole.Owner, Secret, mustChangePassword: false, _clock.UtcNow);
            db.AdminUsers.Add(admin);
            await db.SaveChangesAsync(Token);
            id = admin.Id;
            return true;
        }, Token);
        _adminId = id;
    }

    public async ValueTask DisposeAsync()
    {
        await _provider.DisposeAsync();
        await _database.DisposeAsync();
    }

    [Fact]
    public async Task New_row_is_recorded_with_its_id_and_values()
    {
        var id = await AddRibbonAsync();

        var entry = await SingleEntryAsync(AuditActions.Created);
        Assert.Equal(
            (AuditCategory.Change, nameof(Ribbon), $"{id}", _adminId, "198.51.100.7", _clock.UtcNow),
            (entry.Category, entry.EntityType, entry.EntityId, entry.AdminUserId!.Value, entry.Ip, entry.CreatedAt));
        Assert.Equal(
            """{"isDeleted":{"new":false},"price":{"new":25.50},"nameAr":{"new":"شريط"},"nameEn":{"new":"Ribbon"}}""",
            entry.ChangesJson);
    }

    [Fact]
    public async Task Update_records_only_what_changed()
    {
        await AddRibbonAsync();

        await ChangeAsync(ribbon =>
        {
            ribbon.Price = Money.Create(30).Value;
            ribbon.Name = LocalizedText.Create("شريط جديد", "Ribbon", 100).Value;
            ribbon.Secret = "another";
        });

        var entry = await SingleEntryAsync(AuditActions.Updated);
        Assert.Equal(
            """{"price":{"old":25.50,"new":30},"nameAr":{"old":"شريط","new":"شريط جديد"}}""", entry.ChangesJson);
    }

    [Fact]
    public async Task Delete_records_the_last_values()
    {
        await AddRibbonAsync();

        await InTransactionAsync(async db =>
        {
            db.Remove(await db.Ribbons.SingleAsync(Token));
            await db.SaveChangesAsync(Token);
            return true;
        });

        var entry = await SingleEntryAsync(AuditActions.Deleted);
        Assert.Contains("""nameAr":{"old":"شريط"}""", entry.ChangesJson);
        Assert.DoesNotContain("\"new\"", entry.ChangesJson);
    }

    [Fact]
    public async Task Change_to_unrecorded_values_only_leaves_no_entry()
    {
        await AddRibbonAsync();

        await ChangeAsync(ribbon => ribbon.Secret = "another");
        await InTransactionAsync(async db =>
        {
            (await db.AdminUsers.SingleAsync(Token)).RecordFailure(_clock.UtcNow);
            await db.SaveChangesAsync(Token);
            return true;
        });

        Assert.DoesNotContain(await EntriesAsync(), entry => entry.Action == AuditActions.Updated);
    }

    [Fact]
    public async Task Rolled_back_change_leaves_no_entry()
    {
        await InTransactionAsync<bool>(async db =>
        {
            db.Add(NewRibbon());
            await db.SaveChangesAsync(Token);
            return new Error("REFUSED", "Refused after saving.", ErrorType.Conflict);
        });

        Assert.DoesNotContain(await EntriesAsync(), entry => entry.EntityType == nameof(Ribbon));
    }

    [Fact]
    public async Task Unrecorded_values_never_appear()
    {
        await AddRibbonAsync();
        await ChangeAsync(ribbon => ribbon.Price = Money.Create(1).Value);

        Assert.All(await EntriesAsync(), entry => Assert.DoesNotContain(Secret, entry.ChangesJson));
    }

    [Fact]
    public async Task New_row_outside_a_transaction_is_refused()
    {
        await using var scope = _provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TestDbContext>();
        db.Add(NewRibbon());

        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync(Token));
    }

    [Theory]
    [InlineData(EntityState.Modified)]
    [InlineData(EntityState.Deleted)]
    public async Task Entries_cannot_be_changed_or_deleted(EntityState state)
    {
        await using var scope = _provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TestDbContext>();
        db.Entry(await db.AuditLogs.FirstAsync(Token)).State = state;

        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync(Token));
    }

    /// <summary>T005 of 011: a customer's order lowers stock, which is no admin's doing.</summary>
    [Fact]
    public async Task What_customers_change_too_is_recorded_only_for_an_admin()
    {
        var admin = _adminId;
        _adminId = 0;
        await SaveParcelAsync(parcel => parcel.Weight = 1);
        await SaveParcelAsync(parcel => parcel.Weight = 2);
        Assert.DoesNotContain(await EntriesAsync(), entry => entry.EntityType == nameof(Parcel));

        _adminId = admin;
        await SaveParcelAsync(parcel => parcel.Weight = 3);

        var entry = Assert.Single(await EntriesAsync(), entry => entry.EntityType == nameof(Parcel));
        Assert.Equal((AuditActions.Updated, admin, """{"weight":{"old":2,"new":3}}"""), (entry.Action, entry.AdminUserId!.Value, entry.ChangesJson));
    }

    [Fact]
    public async Task Without_an_admin_everything_else_is_still_recorded()
    {
        _adminId = 0;

        await AddRibbonAsync();

        Assert.Null((await SingleEntryAsync(AuditActions.Created)).AdminUserId);
    }

    [Fact]
    public async Task A_personal_line_is_named_without_what_it_said()
    {
        await SaveParcelAsync(parcel => parcel.Street = "شارع التحرير");
        await SaveParcelAsync(parcel => parcel.Street = "شارع النيل");
        await SaveParcelAsync(parcel => (parcel.Weight, parcel.Street) = (5, null));
        await SaveParcelAsync(parcel => parcel.Street = null);

        var entries = (await EntriesAsync()).Where(entry => entry.EntityType == nameof(Parcel)).ToList();
        Assert.Equal(
            ["""{"street":{},"weight":{"new":0}}""", """{"street":{}}""", """{"street":{},"weight":{"old":0,"new":5}}"""],
            entries.Select(entry => entry.ChangesJson));
    }

    /// <summary>Changes the one parcel there is, or makes it.</summary>
    private Task<Result<bool>> SaveParcelAsync(Action<Parcel> change) => InTransactionAsync<bool>(async db =>
    {
        var parcel = await db.Parcels.SingleOrDefaultAsync(Token) ?? db.Add(new Parcel()).Entity;
        change(parcel);
        await db.SaveChangesAsync(Token);
        return true;
    });

    private static Ribbon NewRibbon() => new()
    {
        Name = LocalizedText.Create("شريط", "Ribbon", 100).Value,
        Price = Money.Create(25.50m).Value,
        Secret = Secret,
    };

    private async Task<int> AddRibbonAsync() => (await InTransactionAsync<int>(async db =>
    {
        var ribbon = NewRibbon();
        db.Add(ribbon);
        await db.SaveChangesAsync(Token);
        return ribbon.Id;
    })).Value;

    private Task<Result<bool>> ChangeAsync(Action<Ribbon> change) => InTransactionAsync<bool>(async db =>
    {
        change(await db.Ribbons.SingleAsync(Token));
        await db.SaveChangesAsync(Token);
        return true;
    });

    private async Task<Result<T>> InTransactionAsync<T>(Func<TestDbContext, Task<Result<T>>> write)
    {
        await using var scope = _provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TestDbContext>();
        return await db.ExecuteInTransactionAsync(_ => write(db), Token);
    }

    private Task<Result<bool>> InTransactionAsync(Func<TestDbContext, Task<bool>> write) =>
        InTransactionAsync<bool>(async db => await write(db));

    private async Task<List<AuditLog>> EntriesAsync()
    {
        await using var scope = _provider.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<TestDbContext>().AuditLogs.AsNoTracking().ToListAsync(Token);
    }

    private async Task<AuditLog> SingleEntryAsync(string action) =>
        Assert.Single(await EntriesAsync(), entry => entry.Action == action && entry.EntityType == nameof(Ribbon));

    private sealed class FixedAdmin(Func<int> id) : ICurrentAdmin
    {
        public int? Id => id() is > 0 and var value ? value : null;

        public Guid? SessionId => null;

        public string? Ip => "198.51.100.7";

        public string? UserAgent => null;
    }
}
