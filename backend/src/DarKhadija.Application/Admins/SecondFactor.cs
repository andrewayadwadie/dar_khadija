using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins;

/// <summary>A 6-digit code from the app, or one of the recovery codes.</summary>
internal sealed class SecondFactor(
    ITotpService totp, ISecurityJournal journal, IAdminLocks locks, SecurityLog log, IClock clock)
{
    /// <summary>Returns the admin, locked, with the code used up. A wrong code counts as a failed attempt.</summary>
    /// <param name="snapshot">Read without tracking or locking.</param>
    public async Task<Result<AdminUser>> UseAsync(
        AdminUser snapshot, string? code, string? recoveryCode, CancellationToken cancellationToken)
    {
        if (!TryUse(snapshot, code, recoveryCode))
        {
            return await journal.RefuseAsync(snapshot.Id, AdminErrors.TwoFactorInvalid, cancellationToken);
        }

        // Checked again under the lock, so two requests cannot both use the same code.
        if (await locks.LockAsync(snapshot.Id, cancellationToken) is not { } admin)
        {
            return AdminErrors.TwoFactorInvalid;
        }

        // Wrong guesses sent at the same moment may have locked the account since it was read.
        if (admin.IsLocked(clock.UtcNow))
        {
            return AdminErrors.Locked(admin.LockoutEndsAt.Value);
        }

        if (!TryUse(admin, code, recoveryCode))
        {
            return AdminErrors.TwoFactorInvalid;
        }

        if (string.IsNullOrEmpty(code))
        {
            log.Add(AuditCategory.Security, AuditActions.RecoveryCodeUsed, admin.Id, admin.Id);
        }

        return admin;
    }

    private bool TryUse(AdminUser admin, string? code, string? recoveryCode)
    {
        if (!string.IsNullOrEmpty(code))
        {
            return totp.FindStep(admin, code) is { } step && admin.TryUseTwoFactorStep(step);
        }

        return !string.IsNullOrEmpty(recoveryCode) && admin.TryUseRecoveryCode(RecoveryCodes.Hash(recoveryCode));
    }
}
