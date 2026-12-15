using System.Text.Json;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using FluentValidation;

namespace DarKhadija.Application.Behaviors;

/// <summary>Runs every FluentValidation validator before the handler and stops on any failure.</summary>
internal static class ValidationDecorator
{
    internal sealed class Command<TCommand, TResult>(
        ICommandHandler<TCommand, TResult> inner, IEnumerable<IValidator<TCommand>> validators)
        : ICommandHandler<TCommand, TResult>
        where TCommand : ICommand<TResult>
    {
        public async Task<Result<TResult>> HandleAsync(TCommand command, CancellationToken cancellationToken) =>
            await ValidateAsync(command, validators, cancellationToken) is { } error
                ? error
                : await inner.HandleAsync(command, cancellationToken);
    }

    internal sealed class Query<TQuery, TResult>(
        IQueryHandler<TQuery, TResult> inner, IEnumerable<IValidator<TQuery>> validators)
        : IQueryHandler<TQuery, TResult>
        where TQuery : IQuery<TResult>
    {
        public async Task<Result<TResult>> HandleAsync(TQuery query, CancellationToken cancellationToken) =>
            await ValidateAsync(query, validators, cancellationToken) is { } error
                ? error
                : await inner.HandleAsync(query, cancellationToken);
    }

    private static async Task<Error?> ValidateAsync<T>(
        T request, IEnumerable<IValidator<T>> validators, CancellationToken cancellationToken)
    {
        var failures = new List<FluentValidation.Results.ValidationFailure>();
        foreach (var validator in validators)
        {
            failures.AddRange((await validator.ValidateAsync(request, cancellationToken)).Errors);
        }

        return failures.Count == 0
            ? null
            : new Error("VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation)
            {
                Fields = failures
                    .GroupBy(failure => ToCamelCase(failure.PropertyName), failure => failure.ErrorMessage)
                    .ToDictionary(group => group.Key, group => group.Distinct().ToArray()),
            };
    }

    private static string ToCamelCase(string path) =>
        string.Join('.', path.Split('.').Select(JsonNamingPolicy.CamelCase.ConvertName));
}
