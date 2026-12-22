using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Behaviors;

/// <summary>Runs a command in one transaction, unless it needs none, and turns known database failures into results.</summary>
internal sealed class TransactionDecorator<TCommand, TResult>(
    ICommandHandler<TCommand, TResult> inner, IAppDbContext db, IExceptionTranslator translator)
    : ICommandHandler<TCommand, TResult>
    where TCommand : ICommand<TResult>
{
    public async Task<Result<TResult>> HandleAsync(TCommand command, CancellationToken cancellationToken)
    {
        try
        {
            if (command is IWithoutTransaction)
            {
                return await inner.HandleAsync(command, cancellationToken);
            }

            return await db.ExecuteInTransactionAsync(token => inner.HandleAsync(command, token), cancellationToken);
        }
        catch (Exception exception) when (translator.Translate(exception) is not null)
        {
            return translator.Translate(exception)!;
        }
    }
}
