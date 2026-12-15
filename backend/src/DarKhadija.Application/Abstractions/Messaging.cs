using System.Diagnostics.CodeAnalysis;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Abstractions;

/// <summary>A use case that changes something. It runs in one database transaction.</summary>
[SuppressMessage("Design", "CA1040:Avoid empty interfaces", Justification = "Carries the result type.")]
public interface ICommand<TResult>;

/// <summary>A use case that only reads.</summary>
[SuppressMessage("Design", "CA1040:Avoid empty interfaces", Justification = "Carries the result type.")]
public interface IQuery<TResult>;

public interface ICommandHandler<in TCommand, TResult>
    where TCommand : ICommand<TResult>
{
    Task<Result<TResult>> HandleAsync(TCommand command, CancellationToken cancellationToken);
}

public interface IQueryHandler<in TQuery, TResult>
    where TQuery : IQuery<TResult>
{
    Task<Result<TResult>> HandleAsync(TQuery query, CancellationToken cancellationToken);
}

/// <summary>Sends a command or query to its one handler.</summary>
public interface IDispatcher
{
    Task<Result<TResult>> SendAsync<TResult>(ICommand<TResult> command, CancellationToken cancellationToken);

    Task<Result<TResult>> QueryAsync<TResult>(IQuery<TResult> query, CancellationToken cancellationToken);
}
