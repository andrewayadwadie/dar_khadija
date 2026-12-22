using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Storefront.Search;

/// <summary>
/// Notes one search for the dashboard's report (008 FR-009). The server counts the results itself. A text that
/// must not be kept is answered like any other, so the answer tells nothing.
/// </summary>
public sealed record LogSearch(Language Language, string? Text) : ICommand<Unit>, IWithoutTransaction;

internal sealed class LogSearchHandler(IAppDbContext db, ISearchService search, IClock clock) : ICommandHandler<LogSearch, Unit>
{
    public async Task<Result<Unit>> HandleAsync(LogSearch command, CancellationToken cancellationToken)
    {
        if (SearchLog.Loggable(command.Text) is { } phrase)
        {
            var found = await search.FindAsync(phrase, cancellationToken);
            db.SearchLogs.Add(SearchLog.Create(command.Text, found.DirectCount, command.Language, clock.UtcNow)!);
            await db.SaveChangesAsync(cancellationToken);
        }

        return default(Unit);
    }
}
