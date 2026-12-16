using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.TwoFactor;

/// <summary>Turns off her own two-factor sign-in, with a code as proof.</summary>
public sealed record DisableTwoFactor(string? Code = null, string? RecoveryCode = null) : ICommand<Unit>;

internal sealed class DisableTwoFactorHandler(
    IAppDbContext db, ICurrentAdmin current, SecondFactor secondFactor, SecurityLog log, IClock clock)
    : ICommandHandler<DisableTwoFactor, Unit>
{
    public async Task<Result<Unit>> HandleAsync(DisableTwoFactor command, CancellationToken cancellationToken)
    {
        var read = await db.ReadCurrentAsync(current, cancellationToken);
        if (read.IsFailure)
        {
            return read.Error;
        }

        var snapshot = read.Value;
        if (!snapshot.TwoFactorEnabled)
        {
            return AdminErrors.TwoFactorNotStarted;
        }

        if (snapshot.IsLocked(clock.UtcNow))
        {
            return AdminErrors.Locked(snapshot.LockoutEndsAt.Value);
        }

        if (await db.IsTwoFactorRequiredAsync(cancellationToken))
        {
            return AdminErrors.TwoFactorRequired;
        }

        var used = await secondFactor.UseAsync(snapshot, command.Code, command.RecoveryCode, cancellationToken);
        if (used.IsFailure)
        {
            return used.Error;
        }

        // Asked again under the lock: turning the rule on locks the same Owner.
        if (await db.IsTwoFactorRequiredAsync(cancellationToken))
        {
            return AdminErrors.TwoFactorRequired;
        }

        var admin = used.Value;
        admin.DisableTwoFactor();
        log.Add(AuditCategory.Security, AuditActions.TwoFactorTurnedOff, admin.Id, admin.Id);
        await db.SaveChangesAsync(cancellationToken);
        return new Unit();
    }
}
