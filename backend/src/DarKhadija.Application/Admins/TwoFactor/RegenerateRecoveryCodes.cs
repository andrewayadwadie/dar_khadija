using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.TwoFactor;

/// <summary>Ten new recovery codes. The old ones stop working.</summary>
public sealed record RegenerateRecoveryCodes(string Code) : ICommand<NewRecoveryCodes>;

/// <param name="RecoveryCodes">Shown once and never again.</param>
public sealed record NewRecoveryCodes(IReadOnlyList<string> RecoveryCodes);

internal sealed class RegenerateRecoveryCodesHandler(
    IAppDbContext db, ICurrentAdmin current, SecondFactor secondFactor, SecurityLog log, IClock clock)
    : ICommandHandler<RegenerateRecoveryCodes, NewRecoveryCodes>
{
    public async Task<Result<NewRecoveryCodes>> HandleAsync(
        RegenerateRecoveryCodes command, CancellationToken cancellationToken)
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

        var used = await secondFactor.UseAsync(snapshot, command.Code, recoveryCode: null, cancellationToken);
        if (used.IsFailure)
        {
            return used.Error;
        }

        var codes = RecoveryCodes.Create();
        used.Value.ReplaceRecoveryCodes([.. codes.Select(RecoveryCodes.Hash)]);
        log.Add(AuditCategory.Security, AuditActions.RecoveryCodesReplaced, used.Value.Id, used.Value.Id);
        await db.SaveChangesAsync(cancellationToken);
        return new NewRecoveryCodes(codes);
    }
}
