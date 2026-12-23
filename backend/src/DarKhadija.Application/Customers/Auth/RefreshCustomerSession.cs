using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Auth;

/// <summary>Swaps the refresh token for a new one and a new access token. Each visit does this once (FR-004).</summary>
public sealed record RefreshCustomerSession(string? RefreshToken) : ICommand<CustomerSession>, IWithoutTransaction;

internal sealed class RefreshCustomerSessionHandler(
    IAppDbContext db, ITokenService tokens, ICustomerLocks locks, CustomerSessions sessions, IClock clock)
    : ICommandHandler<RefreshCustomerSession, CustomerSession>
{
    public async Task<Result<CustomerSession>> HandleAsync(RefreshCustomerSession command, CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(command.RefreshToken))
        {
            return CustomerErrors.SessionEnded;
        }

        var hash = tokens.HashRefreshToken(command.RefreshToken);
        var customerId = await db.CustomerRefreshTokens.Where(row => row.TokenHash == hash)
            .Select(row => (int?)row.CustomerId)
            .SingleOrDefaultAsync(cancellationToken);
        if (customerId is null)
        {
            return CustomerErrors.SessionEnded;
        }

        // A refusal is a success without a session here: a failure would undo the end of a stolen one.
        var renewed = await db.ExecuteInTransactionAsync<CustomerSession?>(
            async token => await RenewAsync(customerId.Value, hash, token), cancellationToken);
        return renewed.Value is { } session ? session : CustomerErrors.SessionEnded;
    }

    /// <summary>Null when the session has ended, or ends now because an old token came back.</summary>
    private async Task<CustomerSession?> RenewAsync(int customerId, string hash, CancellationToken cancellationToken)
    {
        // From here on nobody else can renew or end a session of hers.
        if (await locks.LockAsync(customerId, cancellationToken) is not { MaySignIn: true }
            || await db.CustomerRefreshTokens.SingleOrDefaultAsync(row => row.TokenHash == hash, cancellationToken) is not { } token)
        {
            return null;
        }

        var now = clock.UtcNow;
        switch (token.StateAt(now))
        {
            case RefreshTokenState.Valid:
                break;
            case RefreshTokenState.JustReplaced when await db.CustomerRefreshTokens.AnyAsync(
                row => row.FamilyId == token.FamilyId && row.RevokedAt == null && row.ExpiresAt > now, cancellationToken):
                break;
            case RefreshTokenState.Reused:
                await sessions.EndAsync(customerId, token.FamilyId, RevokeReason.Reused, cancellationToken);
                return null;
            default:
                return null;
        }

        var session = sessions.Renew(token);
        await db.SaveChangesAsync(cancellationToken);
        return session;
    }
}
