using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Auth;

/// <summary>Swaps the refresh token for a new one and a new access token.</summary>
public sealed record RefreshSession(string? RefreshToken) : ICommand<Session>;

internal sealed class RefreshSessionHandler(
    IAppDbContext db, ITokenService tokens, ISecurityJournal journal, IAdminLocks locks, SessionService sessions, IClock clock)
    : ICommandHandler<RefreshSession, Session>
{
    public async Task<Result<Session>> HandleAsync(RefreshSession command, CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(command.RefreshToken))
        {
            return AdminErrors.SessionEnded;
        }

        var hash = tokens.HashRefreshToken(command.RefreshToken);
        var snapshot = await db.RefreshTokens.AsNoTracking()
            .SingleOrDefaultAsync(row => row.TokenHash == hash, cancellationToken);
        if (snapshot is null)
        {
            return AdminErrors.SessionEnded;
        }

        if (snapshot.StateAt(clock.UtcNow) == RefreshTokenState.Reused)
        {
            await journal.EndReusedSessionAsync(snapshot.AdminUserId, snapshot.FamilyId, cancellationToken);
            return AdminErrors.TokenReused;
        }

        if (await locks.LockAsync(snapshot.AdminUserId, cancellationToken) is not { IsActive: true } admin)
        {
            return AdminErrors.SessionEnded;
        }

        // Read again now that nobody else can renew or end this session.
        var now = clock.UtcNow;
        var token = await db.RefreshTokens.SingleAsync(row => row.TokenHash == hash, cancellationToken);
        var mayContinue = token.StateAt(now) switch
        {
            RefreshTokenState.Valid => true,
            RefreshTokenState.JustReplaced => await db.RefreshTokens.AnyAsync(
                row => row.FamilyId == token.FamilyId && row.RevokedAt == null && row.ExpiresAt > now, cancellationToken),
            _ => false,
        };
        if (!mayContinue)
        {
            return AdminErrors.SessionEnded;
        }

        var session = sessions.Renew(admin, token);
        await db.SaveChangesAsync(cancellationToken);
        return session;
    }
}
