using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Admins.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.TwoFactor;

/// <summary>Turns two-factor sign-in on after the first correct code.</summary>
/// <param name="ChallengeToken">Only while signing in; the result then also continues the sign-in.</param>
public sealed record ConfirmTwoFactorSetup(string Code, string? ChallengeToken = null) : ICommand<TwoFactorTurnedOn>;

/// <param name="RecoveryCodes">Shown once and never again.</param>
public sealed record TwoFactorTurnedOn(IReadOnlyList<string> RecoveryCodes, SignInResult? SignIn);

internal sealed class ConfirmTwoFactorSetupHandler(
    IAppDbContext db, ICurrentAdmin current, SignInFlow flow, ITotpService totp, ISecurityJournal journal,
    IChallengeStore challenges, SecurityLog log, IClock clock)
    : ICommandHandler<ConfirmTwoFactorSetup, TwoFactorTurnedOn>
{
    public async Task<Result<TwoFactorTurnedOn>> HandleAsync(
        ConfirmTwoFactorSetup command, CancellationToken cancellationToken)
    {
        var subject = await db.ReadSetupSubjectAsync(current, flow, command.ChallengeToken, cancellationToken);
        if (subject.IsFailure)
        {
            return subject.Error;
        }

        var snapshot = subject.Value;
        if (StateError(snapshot) is { } error)
        {
            return error;
        }

        if (totp.FindStep(snapshot, command.Code) is null)
        {
            return await journal.RefuseAsync(snapshot.Id, AdminErrors.TwoFactorInvalid, cancellationToken);
        }

        var locked = await flow.LockAsync(snapshot, cancellationToken);
        if (locked.IsFailure)
        {
            return locked.Error;
        }

        // Another tab may have finished, or started again with another key.
        var admin = locked.Value;
        if (StateError(admin) is { } changed)
        {
            return changed;
        }

        if (totp.FindStep(admin, command.Code) is not { } step)
        {
            return AdminErrors.TwoFactorInvalid;
        }

        var codes = RecoveryCodes.Create();
        admin.EnableTwoFactor(step, [.. codes.Select(RecoveryCodes.Hash)], clock.UtcNow);
        log.Add(AuditCategory.Security, AuditActions.TwoFactorTurnedOn, admin.Id, admin.Id);

        if (string.IsNullOrEmpty(command.ChallengeToken))
        {
            await db.SaveChangesAsync(cancellationToken);
            return new TwoFactorTurnedOn(codes, null);
        }

        var completed = await challenges.CompleteAsync(command.ChallengeToken, cancellationToken);
        if (completed.IsFailure)
        {
            return completed.Error;
        }

        var next = await flow.ContinueAsync(admin, twoFactorDone: true, cancellationToken);
        return next.IsSuccess ? new TwoFactorTurnedOn(codes, next.Value) : next.Error;
    }

    private static Error? StateError(AdminUser admin) => admin switch
    {
        { TwoFactorEnabled: true } => AdminErrors.TwoFactorAlreadyOn,
        { TwoFactorSecretProtected: null } => AdminErrors.TwoFactorNotStarted,
        _ => null,
    };
}
