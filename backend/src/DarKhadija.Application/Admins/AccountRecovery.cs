using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins;

/// <summary>What an Owner does for another admin, and a server command for any admin. The admin must be locked.</summary>
internal sealed class AccountRecovery(
    IPasswordHasher hasher, SessionService sessions, SecurityLog log, IClock clock)
{
    /// <summary>Two-factor sign-in stays on: a forgotten password is no reason to turn it off.</summary>
    public async Task<Error?> ResetPasswordAsync(
        AdminUser admin, string temporaryPassword, int? byAdminId, CancellationToken cancellationToken)
    {
        if (PasswordPolicy.Check(temporaryPassword) is { } error)
        {
            return error;
        }

        admin.ResetPassword(hasher.Hash(temporaryPassword), clock.UtcNow);
        await sessions.EndAllAsync(admin.Id, RevokeReason.PasswordChanged, cancellationToken);
        log.Add(AuditCategory.Security, AuditActions.PasswordReset, admin.Id, byAdminId);
        return null;
    }

    public async Task<Error?> TurnOffTwoFactorAsync(AdminUser admin, int? byAdminId, CancellationToken cancellationToken)
    {
        if (!admin.TwoFactorEnabled)
        {
            return AdminErrors.TwoFactorNotStarted;
        }

        admin.DisableTwoFactor();
        await sessions.EndAllAsync(admin.Id, RevokeReason.TwoFactorTurnedOff, cancellationToken);
        log.Add(AuditCategory.Security, AuditActions.TwoFactorTurnedOff, admin.Id, byAdminId);
        return null;
    }
}
