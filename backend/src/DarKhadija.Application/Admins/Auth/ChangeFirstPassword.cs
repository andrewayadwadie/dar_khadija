using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.Auth;

/// <summary>Replaces a temporary password before the first session starts (FR-010).</summary>
public sealed record ChangeFirstPassword(string ChallengeToken, string NewPassword) : ICommand<SignInResult>;

internal sealed class ChangeFirstPasswordHandler(
    SignInFlow flow, IPasswordHasher hasher, IChallengeStore challenges, SecurityLog log, IClock clock)
    : ICommandHandler<ChangeFirstPassword, SignInResult>
{
    public async Task<Result<SignInResult>> HandleAsync(ChangeFirstPassword command, CancellationToken cancellationToken)
    {
        var open = await flow.OpenAsync(command.ChallengeToken, ChallengeStep.NewPassword, cancellationToken);
        if (open.IsFailure)
        {
            return open.Error;
        }

        var (challenge, snapshot) = open.Value;
        if (PasswordPolicy.Check(command.NewPassword) is { } error)
        {
            return error;
        }

        if (hasher.Verify(snapshot.PasswordHash, command.NewPassword))
        {
            return AdminErrors.PasswordUnchanged;
        }

        var newHash = hasher.Hash(command.NewPassword);
        var locked = await flow.LockAsync(snapshot, cancellationToken);
        if (locked.IsFailure)
        {
            return locked.Error;
        }

        var completed = await challenges.CompleteAsync(command.ChallengeToken, cancellationToken);
        if (completed.IsFailure)
        {
            return completed.Error;
        }

        var admin = locked.Value;
        admin.ChangePassword(newHash, clock.UtcNow);
        log.Add(AuditCategory.Security, AuditActions.PasswordChanged, admin.Id, admin.Id);
        return await flow.ContinueAsync(admin, challenge.TwoFactorDone, cancellationToken);
    }
}
