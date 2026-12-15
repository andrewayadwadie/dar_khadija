using DarKhadija.Application.Abstractions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Infrastructure.Persistence.Seeding;

/// <summary>
/// Development only: applies migrations, then runs every <see cref="IDataSeeder"/>. It works in the
/// background and keeps trying, so the API starts even while the database is down.
/// </summary>
internal sealed partial class DatabaseInitializer(
    IServiceScopeFactory scopes, ILogger<DatabaseInitializer> logger) : BackgroundService
{
    private static readonly TimeSpan RetryDelay = TimeSpan.FromSeconds(3);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await InitializeAsync(stoppingToken);
                LogReady(logger);
                return;
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
#pragma warning disable CA1031 // Whatever went wrong, the API must keep running and try again.
            catch (Exception exception)
#pragma warning restore CA1031
            {
                LogRetrying(logger, RetryDelay.TotalSeconds, exception);
            }

            await Task.Delay(RetryDelay, stoppingToken).ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
        }
    }

    private async Task InitializeAsync(CancellationToken cancellationToken)
    {
        await using var scope = scopes.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync(cancellationToken);

        foreach (var seeder in scope.ServiceProvider.GetServices<IDataSeeder>().OrderBy(seeder => seeder.Order))
        {
            await seeder.SeedAsync(cancellationToken);
            LogSeeded(logger, seeder.GetType().Name);
        }
    }

    [LoggerMessage(LogLevel.Information, "Database is ready")]
    private static partial void LogReady(ILogger logger);

    [LoggerMessage(LogLevel.Information, "{Seeder} finished")]
    private static partial void LogSeeded(ILogger logger, string seeder);

    [LoggerMessage(LogLevel.Warning, "Database is not ready, trying again in {Seconds} s")]
    private static partial void LogRetrying(ILogger logger, double seconds, Exception exception);
}
