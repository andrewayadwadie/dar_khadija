using DarKhadija.Application.Abstractions;
using DarKhadija.Application.BackInStock;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Infrastructure.BackInStock;

/// <summary>
/// Looks every minute which sizes that somebody waits for can be bought again (016). Several servers may do so at once: none
/// takes an alert that another one has.
/// </summary>
internal sealed partial class BackInStockWatcher(IServiceScopeFactory scopes, ILogger<BackInStockWatcher> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);

    private bool _isAway;

    /// <returns>How many alerts are to be sent now.</returns>
    public async Task<int> LookAsync(CancellationToken cancellationToken)
    {
        for (var count = 0; ;)
        {
            await using var scope = scopes.CreateAsyncScope();
            var found = await scope.ServiceProvider.GetRequiredService<IDispatcher>().SendAsync(new FindReturnedSizes(), cancellationToken);
            count += found.IsSuccess ? found.Value : 0;
            if (found is not { IsSuccess: true, Value: FindReturnedSizes.BatchSize })
            {
                return count; // A full batch means there may be more.
            }
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await Task.Delay(Interval, stoppingToken).ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
            try
            {
                stoppingToken.ThrowIfCancellationRequested();
                await LookAsync(stoppingToken);
                _isAway = false;
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
#pragma warning disable CA1031 // The next look catches up; the API must not stop.
            catch (Exception exception)
#pragma warning restore CA1031
            {
                if (!_isAway)
                {
                    LogAway(logger, exception);
                }

                _isAway = true;
            }
        }
    }

    [LoggerMessage(LogLevel.Error, "Nobody can look which sizes are back, so no alerts are sent until this works again")]
    private static partial void LogAway(ILogger logger, Exception exception);
}
