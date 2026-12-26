using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Outbox;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Infrastructure.Outbox;

/// <summary>
/// Hands every due row of the outbox to its handler (014), one after the other. Several servers may do so at once: none
/// waits for a row another one has, and the row of one that dies comes back by itself.
/// </summary>
internal sealed partial class OutboxProcessor(IServiceScopeFactory scopes, IClock clock, ILogger<OutboxProcessor> logger)
    : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromSeconds(5);

    private static readonly TimeSpan IntervalWhenAway = TimeSpan.FromMinutes(1);

    /// <summary>How long a row belongs to the server that took it.</summary>
    private static readonly TimeSpan Hold = TimeSpan.FromMinutes(2);

    /// <summary>A handler ends well before its row belongs to somebody else.</summary>
    private static readonly TimeSpan HandlerTime = TimeSpan.FromSeconds(90);

    private bool _isAway;

    /// <summary>Does what is due, and says once when the database cannot be asked.</summary>
    /// <returns>How long to wait before the next look.</returns>
    public async Task<TimeSpan> LookAsync(CancellationToken cancellationToken)
    {
        try
        {
            await ProcessDueAsync(cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
#pragma warning disable CA1031 // The rows wait in the database; the API must not stop.
        catch (Exception exception)
#pragma warning restore CA1031
        {
            if (!_isAway)
            {
                LogAway(logger, exception);
            }

            _isAway = true;
            return IntervalWhenAway;
        }

        if (_isAway)
        {
            LogBack(logger);
        }

        _isAway = false;
        return Interval;
    }

    /// <returns>How many rows were taken, whether or not they could be done.</returns>
    public async Task<int> ProcessDueAsync(CancellationToken cancellationToken)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var count = 0;
        while (await TakeAsync(db, cancellationToken) is { } row)
        {
            count++;
            await FinishAsync(db, row, await IsDoneAsync(row, cancellationToken), cancellationToken);
        }

        return count;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var wait = Interval; // Leaves the start of the API alone.
        while (!stoppingToken.IsCancellationRequested)
        {
            await Task.Delay(wait, stoppingToken).ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
            try
            {
                stoppingToken.ThrowIfCancellationRequested();
                wait = await LookAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
        }
    }

    /// <summary>
    /// Takes the next due row and counts the try, in one statement. READPAST leaves out what another server is taking;
    /// READCOMMITTEDLOCK is what it needs in a database with snapshot reads.
    /// </summary>
    private async Task<OutboxMessage?> TakeAsync(AppDbContext db, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        var rows = await db.Set<OutboxMessage>().FromSql($"""
            WITH Due AS (
                SELECT TOP (1) * FROM OutboxMessages WITH (READCOMMITTEDLOCK, UPDLOCK, ROWLOCK, READPAST)
                WHERE ProcessedAt IS NULL AND FailedAt IS NULL AND NextTryAt <= {now}
                ORDER BY NextTryAt, Id)
            UPDATE Due SET NextTryAt = {now + Hold}, Attempts = Attempts + 1
            OUTPUT inserted.*
            """).AsNoTracking().ToListAsync(cancellationToken);
        return rows.SingleOrDefault();
    }

    private async Task<bool> IsDoneAsync(OutboxMessage row, CancellationToken cancellationToken)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(HandlerTime);
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            if (HandlerOf(row, scope.ServiceProvider) is not { } handler)
            {
                LogNoHandler(logger, row.Type, row.Id);
                return false;
            }

            var done = await handler.HandleAsync(row.Payload, limit.Token);
            if (done.IsFailure)
            {
                LogNotDone(logger, row.Type, row.Id, row.Attempts, done.Error.Code);
            }

            return done.IsSuccess;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw; // The API is stopping. The row comes back.
        }
#pragma warning disable CA1031 // It is tried again, and the next row must not wait for it.
        catch (Exception exception)
#pragma warning restore CA1031
        {
            LogThrew(logger, exception, row.Type, row.Id, row.Attempts);
            return false;
        }
    }

    private async Task FinishAsync(AppDbContext db, OutboxMessage row, bool isDone, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        var open = db.Set<OutboxMessage>().Where(found => found.Id == row.Id && found.ProcessedAt == null && found.FailedAt == null);
        if (isDone)
        {
            await open.ExecuteUpdateAsync(set => set.SetProperty(found => found.ProcessedAt, now), cancellationToken);
            return;
        }

        // Whoever has taken it since then has counted another try, and decides about it.
        open = open.Where(found => found.Attempts == row.Attempts);
        if (OutboxRetries.NextTry(row.Attempts, row.CreatedAt, now) is { } next)
        {
            await open.ExecuteUpdateAsync(set => set.SetProperty(found => found.NextTryAt, next), cancellationToken);
            return;
        }

        // First what the handler has to note: were it the other way round, a failure here would never be repeated.
        await using var scope = scopes.CreateAsyncScope();
        if (HandlerOf(row, scope.ServiceProvider) is { } handler)
        {
            await handler.GiveUpAsync(row.Payload, cancellationToken);
        }

        await open.ExecuteUpdateAsync(set => set.SetProperty(found => found.FailedAt, now), cancellationToken);
        LogGivenUp(logger, row.Type, row.Id, row.Attempts);
    }

    private static IOutboxHandler? HandlerOf(OutboxMessage row, IServiceProvider services) =>
        services.GetServices<IOutboxHandler>().SingleOrDefault(handler => handler.Type == row.Type);

    [LoggerMessage(LogLevel.Error, "The outbox cannot be read, so nothing is sent until it can")]
    private static partial void LogAway(ILogger logger, Exception exception);

    [LoggerMessage(LogLevel.Information, "The outbox can be read again")]
    private static partial void LogBack(ILogger logger);

    [LoggerMessage(LogLevel.Error, "Nothing handles {Type}, row {Id} of the outbox")]
    private static partial void LogNoHandler(ILogger logger, string type, long id);

    [LoggerMessage(LogLevel.Warning, "{Type}, row {Id} of the outbox, failed at try {Attempt} with {ErrorCode}")]
    private static partial void LogNotDone(ILogger logger, string type, long id, int attempt, string errorCode);

    [LoggerMessage(LogLevel.Error, "{Type}, row {Id} of the outbox, failed at try {Attempt}")]
    private static partial void LogThrew(ILogger logger, Exception exception, string type, long id, int attempt);

    [LoggerMessage(LogLevel.Error, "{Type}, row {Id} of the outbox, was given up after {Attempts} tries")]
    private static partial void LogGivenUp(ILogger logger, string type, long id, int attempts);
}
