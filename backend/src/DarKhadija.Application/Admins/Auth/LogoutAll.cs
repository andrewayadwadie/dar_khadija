using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.Auth;

/// <summary>Signs the admin out on every device, this one included.</summary>
public sealed record LogoutAll : ICommand<Unit>;

internal sealed class LogoutAllHandler(
    IAppDbContext db, ICurrentAdmin current, IAdminLocks locks, SessionService sessions, SecurityLog log)
    : ICommandHandler<LogoutAll, Unit>
{
    public async Task<Result<Unit>> HandleAsync(LogoutAll command, CancellationToken cancellationToken)
    {
        if (current.Id is not { } id)
        {
            return AdminErrors.SessionEnded;
        }

        await locks.LockAsync(id, cancellationToken);
        await sessions.EndAllAsync(id, RevokeReason.SignedOutEverywhere, cancellationToken);
        log.Add(AuditCategory.SignIn, AuditActions.SignedOutEverywhere, id, id);
        await db.SaveChangesAsync(cancellationToken);
        return new Unit();
    }
}
