using System.Diagnostics.CodeAnalysis;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Abstractions;

/// <summary>A use case that changes something. It runs in one database transaction, unless it is <see cref="IWithoutTransaction"/>.</summary>
[SuppressMessage("Design", "CA1040:Avoid empty interfaces", Justification = "Carries the result type.")]
public interface ICommand<TResult>;

/// <summary>
/// A command that saves at most once, so it needs no transaction around it. One that also reads through the
/// cache must be this: the cache fills itself outside the transaction's flow, where EF Core refuses to query.
/// </summary>
[SuppressMessage("Design", "CA1040:Avoid empty interfaces", Justification = "Marker, read by the transaction decorator.")]
public interface IWithoutTransaction;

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
