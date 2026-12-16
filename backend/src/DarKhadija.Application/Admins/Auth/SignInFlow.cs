using System.Security.Cryptography;
using System.Text;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Auth;

public enum SignInStep
{
    SignedIn,
    TwoFactorCode,
    NewPassword,
    TwoFactorSetup,
}

/// <summary>Either a session, or the next step with the token that opens it.</summary>
public sealed record SignInResult(SignInStep Step, string? ChallengeToken, Session? Session);

internal sealed record OpenStep(Challenge Challenge, AdminUser Admin);

/// <summary>The steps between a correct password and a session: code, new password, two-factor setup.</summary>
internal sealed class SignInFlow(
    IAppDbContext db, IChallengeStore challenges, IAdminLocks locks, SessionService sessions, SecurityLog log, IClock clock)
{
    /// <summary>Decides what comes next for an admin who is locked by this request, and saves.</summary>
    public async Task<Result<SignInResult>> ContinueAsync(
        AdminUser admin, bool twoFactorDone, CancellationToken cancellationToken)
    {
        if (admin.TwoFactorEnabled && !twoFactorDone)
        {
            return await AskAsync(ChallengeStep.TwoFactorCode, SignInStep.TwoFactorCode);
        }

        if (admin.MustChangePassword)
        {
            return await AskAsync(ChallengeStep.NewPassword, SignInStep.NewPassword);
        }

        if (!admin.TwoFactorEnabled && await db.IsTwoFactorRequiredAsync(cancellationToken))
        {
            return await AskAsync(ChallengeStep.TwoFactorSetup, SignInStep.TwoFactorSetup);
        }

        admin.CompleteSignIn(clock.UtcNow);
        var session = sessions.Start(admin);
        log.Add(AuditCategory.SignIn, AuditActions.SignedIn, admin.Id, admin.Id);
        await db.SaveChangesAsync(cancellationToken);
        return new SignInResult(SignInStep.SignedIn, null, session);

        async Task<Result<SignInResult>> AskAsync(ChallengeStep step, SignInStep answer)
        {
            await db.SaveChangesAsync(cancellationToken);
            var token = await challenges.IssueAsync(
                new Challenge(admin.Id, step, StampOf(admin), twoFactorDone), cancellationToken);
            return new SignInResult(answer, token, null);
        }
    }

    /// <summary>Loads the admin of an open step again, because much can change in 5 minutes.</summary>
    public async Task<Result<OpenStep>> OpenAsync(string token, ChallengeStep step, CancellationToken cancellationToken)
    {
        var found = await challenges.FindAsync(token, step, cancellationToken);
        if (found.IsFailure)
        {
            return found.Error;
        }

        var challenge = found.Value;
        var admin = await db.AdminUsers.AsNoTracking()
            .SingleOrDefaultAsync(row => row.Id == challenge.AdminId, cancellationToken);
        if (admin is null || !admin.IsActive || StampOf(admin) != challenge.PasswordStamp)
        {
            return AdminErrors.ChallengeExpired;
        }

        return admin.IsLocked(clock.UtcNow)
            ? AdminErrors.Locked(admin.LockoutEndsAt.Value)
            : new OpenStep(challenge, admin);
    }

    /// <summary>Holds the admin, and refuses when something that matters changed since <paramref name="snapshot"/>.</summary>
    public async Task<Result<AdminUser>> LockAsync(AdminUser snapshot, CancellationToken cancellationToken)
    {
        var admin = await locks.LockAsync(snapshot.Id, cancellationToken);
        if (admin is not null && admin.IsLocked(clock.UtcNow))
        {
            return AdminErrors.Locked(admin.LockoutEndsAt.Value);
        }

        return admin is null || !IsUnchanged(admin, snapshot) ? AdminErrors.ChallengeExpired : admin;
    }

    public static bool IsUnchanged(AdminUser locked, AdminUser snapshot) =>
        locked.IsActive && locked.PasswordHash == snapshot.PasswordHash;

    private static string StampOf(AdminUser admin) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(admin.PasswordHash)));
}
