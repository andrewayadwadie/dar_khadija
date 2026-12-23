using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Auth;

/// <summary>
/// Deletes up to one batch of tokens whose own time is over, and returns how many. A session may last a year and
/// gets a new token with every visit, so its old ones do not wait for its end. One that comes back later is then
/// unknown and refused like any other.
/// </summary>
public sealed record DeleteEndedCustomerTokens(int BatchSize) : ICommand<int>;

internal sealed class DeleteEndedCustomerTokensHandler(IAppDbContext db, IClock clock)
    : ICommandHandler<DeleteEndedCustomerTokens, int>
{
    public async Task<Result<int>> HandleAsync(DeleteEndedCustomerTokens command, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        return await db.CustomerRefreshTokens
            .Where(token => token.ExpiresAt < now)
            .OrderBy(token => token.Id).Take(command.BatchSize)
            .ExecuteDeleteAsync(cancellationToken);
    }
}
