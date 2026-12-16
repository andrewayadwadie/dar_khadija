using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Application.Behaviors;

/// <summary>
/// Clears the cache after a command that shoppers can see the result of. It is outside the transaction:
/// cleared earlier, another request could cache the old data again just before the commit.
/// </summary>
internal sealed partial class PublicChangesDecorator<TCommand, TResult>(
    ICommandHandler<TCommand, TResult> inner,
    ICacheService cache,
    IStorefrontRevalidator storefront,
    ILogger<PublicChangesDecorator<TCommand, TResult>> logger)
    : ICommandHandler<TCommand, TResult>
    where TCommand : ICommand<TResult>
{
    public async Task<Result<TResult>> HandleAsync(TCommand command, CancellationToken cancellationToken)
    {
        var result = await inner.HandleAsync(command, cancellationToken);
        if (result.IsFailure || command is not IPublicChange { ChangedTags: { Count: > 0 } tags })
        {
            return result;
        }

        try
        {
            // It is saved, so a caller who has gone away no longer matters.
            await cache.InvalidateTagsAsync(tags, CancellationToken.None);
        }
#pragma warning disable CA1031 // Saved is saved; the old copy expires by itself.
        catch (Exception exception)
#pragma warning restore CA1031
        {
            LogNotCleared(logger, exception, string.Join(", ", tags));
        }

        storefront.Queue(tags);
        return result;
    }

    [LoggerMessage(LogLevel.Error, "The cache could not be cleared for {Tags}")]
    private static partial void LogNotCleared(ILogger logger, Exception exception, string tags);
}
