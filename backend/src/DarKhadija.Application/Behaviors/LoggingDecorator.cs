using System.Diagnostics;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Application.Behaviors;

/// <summary>Logs name, outcome and duration. Never logs request values: they may hold personal data.</summary>
internal static partial class LoggingDecorator
{
    internal sealed class Command<TCommand, TResult>(
        ICommandHandler<TCommand, TResult> inner, ILogger<Command<TCommand, TResult>> logger)
        : ICommandHandler<TCommand, TResult>
        where TCommand : ICommand<TResult>
    {
        public Task<Result<TResult>> HandleAsync(TCommand command, CancellationToken cancellationToken) =>
            RunAsync(logger, typeof(TCommand).Name, () => inner.HandleAsync(command, cancellationToken));
    }

    internal sealed class Query<TQuery, TResult>(
        IQueryHandler<TQuery, TResult> inner, ILogger<Query<TQuery, TResult>> logger)
        : IQueryHandler<TQuery, TResult>
        where TQuery : IQuery<TResult>
    {
        public Task<Result<TResult>> HandleAsync(TQuery query, CancellationToken cancellationToken) =>
            RunAsync(logger, typeof(TQuery).Name, () => inner.HandleAsync(query, cancellationToken));
    }

    private static async Task<Result<TResult>> RunAsync<TResult>(
        ILogger logger, string name, Func<Task<Result<TResult>>> next)
    {
        var start = Stopwatch.GetTimestamp();
        var result = await next();
        var elapsed = Stopwatch.GetElapsedTime(start).TotalMilliseconds;

        if (result.IsSuccess)
        {
            LogSucceeded(logger, name, elapsed);
        }
        else
        {
            LogFailed(logger, name, result.Error.Code, elapsed);
        }

        return result;
    }

    [LoggerMessage(LogLevel.Information, "{UseCase} succeeded in {ElapsedMs:0.0} ms")]
    private static partial void LogSucceeded(ILogger logger, string useCase, double elapsedMs);

    [LoggerMessage(LogLevel.Warning, "{UseCase} failed with {ErrorCode} in {ElapsedMs:0.0} ms")]
    private static partial void LogFailed(ILogger logger, string useCase, string errorCode, double elapsedMs);
}
