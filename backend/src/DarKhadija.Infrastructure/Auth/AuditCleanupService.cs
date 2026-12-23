using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Admins.Audit;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Application.Search;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Infrastructure.Auth;

/// <summary>Deletes old sign-in entries, finished sessions and old search logs once a day.</summary>
internal sealed partial class AuditCleanupService(IServiceScopeFactory scopes, ILogger<AuditCleanupService> logger)
    : BackgroundService
{
    private const int BatchSize = 1000;

    /// <summary>Leaves the start of the API alone.</summary>
    private static readonly TimeSpan FirstRun = TimeSpan.FromMinutes(5);

    private static readonly TimeSpan Interval = TimeSpan.FromDays(1);

    public async Task CleanAsync(CancellationToken cancellationToken)
    {
        await RepeatAsync(new DeleteExpiredSignInEntries(BatchSize), cancellationToken);
        await RepeatAsync(new DeleteExpiredRefreshTokens(BatchSize), cancellationToken);
        await RepeatAsync(new DeleteEndedCustomerTokens(BatchSize), cancellationToken);
        await RepeatAsync(new DeleteOldSearchLogs(BatchSize), cancellationToken);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var wait = FirstRun;
        while (!stoppingToken.IsCancellationRequested)
        {
            await Task.Delay(wait, stoppingToken).ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
            wait = Interval;
            try
            {
                stoppingToken.ThrowIfCancellationRequested();
                await CleanAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
#pragma warning disable CA1031 // Tomorrow's run catches up; the API must not stop.
            catch (Exception exception)
#pragma warning restore CA1031
            {
                LogFailed(logger, exception);
            }
        }
    }

    private async Task RepeatAsync(ICommand<int> command, CancellationToken cancellationToken)
    {
        await using var scope = scopes.CreateAsyncScope();
        var dispatcher = scope.ServiceProvider.GetRequiredService<IDispatcher>();
        while (await dispatcher.SendAsync(command, cancellationToken) is { IsSuccess: true, Value: BatchSize })
        {
            // A full batch means there may be more.
        }
    }

    [LoggerMessage(LogLevel.Error, "Cleaning up old entries failed")]
    private static partial void LogFailed(ILogger logger, Exception exception);
}
