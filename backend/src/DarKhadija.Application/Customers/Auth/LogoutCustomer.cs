using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Auth;

/// <summary>Ends the session of this refresh token. Succeeds also when it has already ended.</summary>
public sealed record LogoutCustomer(string? RefreshToken) : ICommand<Unit>;

internal sealed class LogoutCustomerHandler(
    IAppDbContext db, ITokenService tokens, ICustomerLocks locks, CustomerSessions sessions)
    : ICommandHandler<LogoutCustomer, Unit>
{
    public async Task<Result<Unit>> HandleAsync(LogoutCustomer command, CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(command.RefreshToken))
        {
            return new Unit();
        }

        var hash = tokens.HashRefreshToken(command.RefreshToken);
        var token = await db.CustomerRefreshTokens.AsNoTracking()
            .SingleOrDefaultAsync(row => row.TokenHash == hash, cancellationToken);
        if (token is not null)
        {
            await locks.LockAsync(token.CustomerId, cancellationToken);
            await sessions.EndAsync(token.CustomerId, token.FamilyId, RevokeReason.SignedOut, cancellationToken);
        }

        return new Unit();
    }
}
