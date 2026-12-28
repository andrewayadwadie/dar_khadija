using System.Diagnostics;
using System.Net;
using DarKhadija.Api.Commands;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Settings;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Admins;

/// <summary>What the scripts of the live server call (016): the tables before a release, and whether the shop may open.</summary>
public sealed class ServerCommandsTests(Backing backing)
{
    /// <summary>The one before the messages of 016.</summary>
    private const string Older = "20261226153431_OverviewAndCustomers";

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>The real program, with the one setting it has on the server while it changes the tables.</summary>
    [Fact]
    public async Task Migrate_fills_an_empty_database_and_ends()
    {
        await using var logins = await ShopLogins.CreateAsync(backing);

        var (exitCode, output) = await RunProgramAsync(logins.Owner, "migrate");

        Assert.True(exitCode == 0, output);
        Assert.Contains("_Initial", output);
        Assert.Contains("_Notifications", output);
        Assert.DoesNotContain("listening", output, StringComparison.OrdinalIgnoreCase);

        await using var api = Api(logins.Owner);
        Assert.Equal((0, "The tables are up to date."), await RunAsync(api, "migrate"));
    }

    [Fact]
    public async Task Migrate_brings_an_older_database_up_to_date_and_keeps_its_rows()
    {
        await using var logins = await ShopLogins.CreateAsync(backing);
        await using var api = Api(logins.Owner);
        await api.Services.WithDbAsync(async db =>
        {
            await db.GetService<IMigrator>().MigrateAsync(Older, Token);
            return await db.Database.ExecuteSqlAsync($"UPDATE SiteSettings SET LowStockThreshold = 7", Token);
        });

        var first = await RunAsync(api, "migrate");
        var second = await RunAsync(api, "migrate");

        Assert.Equal(0, first.ExitCode);
        Assert.StartsWith("Applied: 20261227100226_Notifications", first.Output);
        Assert.Equal((0, "The tables are up to date."), second);
        Assert.Equal(7, await api.Services.WithDbAsync(db => db.SiteSettings.Select(settings => settings.LowStockThreshold).SingleAsync(Token)));
    }

    [Fact]
    public async Task Migrate_with_the_login_of_the_api_fails_and_says_where()
    {
        await using var logins = await ShopLogins.CreateAsync(backing);

        await using var api = Api(logins.App);
        var (exitCode, output) = await RunAsync(api, "migrate");

        Assert.Equal(1, exitCode);
        Assert.Matches("error [0-9]+ of SQL Server", output);
        Assert.DoesNotContain("dk_app", output);
    }

    [Fact]
    public async Task The_script_can_run_again_and_sets_what_the_shop_needs()
    {
        await using var logins = await ShopLogins.CreateAsync(backing);
        await using var api = Api(logins.Owner);
        await RunAsync(api, "migrate");

        await logins.RunScriptAsync();

        SqlConnection.ClearAllPools();
        Assert.Equal((0, "The tables are up to date."), await RunAsync(api, "migrate"));
        Assert.Equal("1 SIMPLE", await api.Services.WithDbAsync(db => db.Database
            .SqlQuery<string>($"SELECT CONCAT(CAST(is_read_committed_snapshot_on AS int), ' ', recovery_model_desc) AS Value FROM sys.databases WHERE database_id = DB_ID()")
            .SingleAsync(Token)));
    }

    /// <summary>An order and a guest's review need everything the API asks of the database: locks, raw SQL and a sequence.</summary>
    [Fact]
    public async Task The_api_runs_with_a_login_that_cannot_change_a_table()
    {
        await using var logins = await ShopLogins.CreateAsync(backing);
        await using (var owner = Api(logins.Owner))
        {
            Assert.Equal(0, (await RunAsync(owner, "migrate")).ExitCode);
        }

        await using var shop = await OrderSetup.StartAsync(backing, settings: new() { ["ConnectionStrings:Database"] = logins.App });
        var (product, variant) = await shop.Catalog.StockedAsync(3);
        var buyer = await shop.BuyerAsync("+201001234567", (variant, 1));

        Assert.StartsWith("DK-", await buyer.OrderAsync(shop), StringComparison.Ordinal);
        (await new Shopper(shop.Api).RateAsync(product, 5)).Ok();

        Assert.Equal("dk_app", await shop.Api.WithDbAsync(db =>
            db.Database.SqlQuery<string>($"SELECT SUSER_SNAME() AS Value").SingleAsync(Token)));
        foreach (var change in (string[])
            ["ALTER TABLE Orders ADD Extra int", "DROP TABLE Reviews", "CREATE TABLE Extra (Id int)", "TRUNCATE TABLE AuditLogs"])
        {
#pragma warning disable EF1002 // The four texts above.
            await Assert.ThrowsAsync<SqlException>(() =>
                shop.Api.WithDbAsync(db => db.Database.ExecuteSqlRawAsync(change, Token)));
#pragma warning restore EF1002
        }
    }

    [Fact]
    public async Task Can_open_names_everything_that_is_missing()
    {
        await using var api = await AdminApi.StartAsync(backing, settings: new()
        {
            ["WhatsApp:Mode"] = "Mailbox",
            ["WhatsApp:Mailbox"] = "mailbox@example.com",
        });

        var (exitCode, output) = await RunAsync(api.Services, "can-open");

        Assert.Equal(1, exitCode);
        Assert.Contains("test mailbox", output);
        Assert.Contains("server's disk", output);
        Assert.Contains("privacy page", output);
        Assert.Contains("terms", output);
    }

    [Fact]
    public async Task Can_open_says_yes_when_nothing_is_missing()
    {
        await using var api = await AdminApi.StartAsync(backing, settings: new()
        {
            ["Storage:Provider"] = "R2",
            ["Storage:R2:Endpoint"] = "https://r2.example.com",
            ["Storage:R2:Bucket"] = "pictures",
            ["Storage:R2:AccessKey"] = "test",
            ["Storage:R2:SecretKey"] = "test",
        });
        var owner = await api.SignInAsOwnerAsync();
        await PublishAsync(owner, PageKeys.Privacy);

        var early = await RunAsync(api.Services, "can-open");
        Assert.Equal(1, early.ExitCode);
        Assert.Equal(2, early.Output.Split('\n').Length); // The heading, and the terms alone.
        Assert.Contains("terms", early.Output);

        await PublishAsync(owner, PageKeys.Terms);
        Assert.Equal((0, "The shop can be opened."), await RunAsync(api.Services, "can-open"));
    }

    private static async Task PublishAsync(Browser owner, string key)
    {
        async Task<string?> VersionAsync() => (await owner.GetAsync($"/pages/{key}")).Text("version");
        (await owner.PutAsync($"/pages/{key}/draft", new PageBody(
            TitleAr: "عنوان", TitleEn: "Title", BodyHtmlAr: "<p>نص</p>", BodyHtmlEn: "<p>Text</p>",
            Version: await VersionAsync()))).Ok();
        (await owner.PostAsync($"/pages/{key}/publish", new { version = await VersionAsync() })).Ok();
    }

    private ApiFactory Api(string connection) =>
        new(connection, backing.Redis) { EnvironmentName = Environments.Production, TestServices = WithoutJobs };

    /// <summary>They would look for tables that are not there yet.</summary>
    private static void WithoutJobs(IServiceCollection services)
    {
        foreach (var job in services.Where(service => service.ServiceType == typeof(IHostedService)
            && service.ImplementationType?.Assembly == typeof(AppDbContext).Assembly).ToList())
        {
            services.Remove(job);
        }
    }

    private static Task<(int ExitCode, string Output)> RunAsync(ApiFactory api, string command) => RunAsync(api.Services, command);

    private static async Task<(int ExitCode, string Output)> RunAsync(IServiceProvider services, string command)
    {
        await using var output = new StringWriter();
        var exitCode = await AdminCommands.RunAsync(services, [command], new AdminConsole(_ => null, _ => null, output), Token);
        return (exitCode, output.ToString().Trim());
    }

    private static async Task<(int ExitCode, string Output)> RunProgramAsync(string connection, string command)
    {
        var start = new ProcessStartInfo("dotnet", [typeof(AdminCommands).Assembly.Location, "admin", command])
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            WorkingDirectory = AppContext.BaseDirectory,
            Environment = { ["ASPNETCORE_ENVIRONMENT"] = "Production", ["ConnectionStrings__Database"] = connection },
        };
        using var process = Process.Start(start)!;
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(Token);
        limit.CancelAfter(TimeSpan.FromMinutes(2));
        try
        {
            var error = process.StandardError.ReadToEndAsync(limit.Token);
            var output = await process.StandardOutput.ReadToEndAsync(limit.Token) + await error;
            await process.WaitForExitAsync(limit.Token);
            return (process.ExitCode, output);
        }
        finally
        {
            if (!process.HasExited)
            {
                process.Kill();
            }
        }
    }
}

internal static class ServiceProviderExtensions
{
    public static async Task<T> WithDbAsync<T>(this IServiceProvider services, Func<AppDbContext, Task<T>> use)
    {
        await using var scope = services.CreateAsyncScope();
        return await use(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }
}
