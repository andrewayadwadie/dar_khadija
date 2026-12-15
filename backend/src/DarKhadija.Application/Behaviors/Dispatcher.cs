using System.Collections.Concurrent;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Application.Behaviors;

internal sealed class Dispatcher(IServiceProvider services) : IDispatcher
{
    private static readonly ConcurrentDictionary<(Type Request, Type Result), object> Invokers = new();

    public Task<Result<TResult>> SendAsync<TResult>(ICommand<TResult> command, CancellationToken cancellationToken) =>
        InvokerFor<TResult>(typeof(CommandInvoker<,>), command).InvokeAsync(services, command, cancellationToken);

    public Task<Result<TResult>> QueryAsync<TResult>(IQuery<TResult> query, CancellationToken cancellationToken) =>
        InvokerFor<TResult>(typeof(QueryInvoker<,>), query).InvokeAsync(services, query, cancellationToken);

    /// <summary>Callers know only the interface, so the concrete request type is closed over once and reused.</summary>
    private static IInvoker<TResult> InvokerFor<TResult>(Type openInvoker, object request) =>
        (IInvoker<TResult>)Invokers.GetOrAdd(
            (request.GetType(), typeof(TResult)),
            static (key, invoker) => Activator.CreateInstance(invoker.MakeGenericType(key.Request, key.Result))!,
            openInvoker);

    private interface IInvoker<TResult>
    {
        Task<Result<TResult>> InvokeAsync(IServiceProvider services, object request, CancellationToken cancellationToken);
    }

    private sealed class CommandInvoker<TCommand, TResult> : IInvoker<TResult>
        where TCommand : ICommand<TResult>
    {
        public Task<Result<TResult>> InvokeAsync(IServiceProvider services, object request, CancellationToken cancellationToken) =>
            services.GetRequiredService<ICommandHandler<TCommand, TResult>>().HandleAsync((TCommand)request, cancellationToken);
    }

    private sealed class QueryInvoker<TQuery, TResult> : IInvoker<TResult>
        where TQuery : IQuery<TResult>
    {
        public Task<Result<TResult>> InvokeAsync(IServiceProvider services, object request, CancellationToken cancellationToken) =>
            services.GetRequiredService<IQueryHandler<TQuery, TResult>>().HandleAsync((TQuery)request, cancellationToken);
    }
}
