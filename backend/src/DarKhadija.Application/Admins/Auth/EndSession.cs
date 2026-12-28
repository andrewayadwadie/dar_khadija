using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Auth;

/// <summary>
/// Ends one of her own sessions (016, US5). Succeeds also when it is over already. Another admin's is answered like one
/// that does not exist.
/// </summary>
public sealed record EndSession(Guid Id) : ICommand<Unit>;

internal sealed class EndSessionHandler(
    IAppDbContext db, ICurrentAdmin current, IAdminLocks locks, SessionService sessions, SecurityLog log, IClock clock)
    : ICommandHandler<EndSession, Unit>
{
    public async Task<Result<Unit>> HandleAsync(EndSession command, CancellationToken cancellationToken)
    {
        if (current.Id is not { } id)
        {
            return AdminErrors.SessionEnded;
        }

        await locks.LockAsync(id, cancellationToken); // Nobody renews it meanwhile.
        var tokens = db.RefreshTokens.Where(token => token.AdminUserId == id && token.FamilyId == command.Id);
        if (!await tokens.AnyAsync(cancellationToken))
        {
            return AdminErrors.SessionNotFound;
        }

        var now = clock.UtcNow;
        if (await tokens.AnyAsync(token => token.RevokedAt == null && token.ExpiresAt > now, cancellationToken))
        {
            await sessions.EndAsync(id, command.Id, RevokeReason.EndedFromList, cancellationToken);
            log.Add(AuditCategory.SignIn, AuditActions.SessionEnded, id, id);
            await db.SaveChangesAsync(cancellationToken);
        }

        return new Unit();
    }
}
