using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Auth;

/// <summary>Ends the session of this refresh token. Succeeds also when it has already ended.</summary>
public sealed record Logout(string? RefreshToken) : ICommand<Unit>;

internal sealed class LogoutHandler(
    IAppDbContext db, ITokenService tokens, IAdminLocks locks, SessionService sessions, SecurityLog log)
    : ICommandHandler<Logout, Unit>
{
    public async Task<Result<Unit>> HandleAsync(Logout command, CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(command.RefreshToken))
        {
            return new Unit();
        }

        var hash = tokens.HashRefreshToken(command.RefreshToken);
        var token = await db.RefreshTokens.AsNoTracking()
            .SingleOrDefaultAsync(row => row.TokenHash == hash, cancellationToken);
        if (token is null)
        {
            return new Unit();
        }

        await locks.LockAsync(token.AdminUserId, cancellationToken);
        if (await sessions.EndAsync(token.AdminUserId, token.FamilyId, RevokeReason.SignedOut, cancellationToken) > 0)
        {
            log.Add(AuditCategory.SignIn, AuditActions.SignedOut, token.AdminUserId, token.AdminUserId);
            await db.SaveChangesAsync(cancellationToken);
        }

        return new Unit();
    }
}
