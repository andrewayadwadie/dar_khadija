using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.Auth;

/// <summary>The second step of signing in: a code from the app, or a recovery code.</summary>
public sealed record VerifyTwoFactor(string ChallengeToken, string? Code = null, string? RecoveryCode = null)
    : ICommand<SignInResult>;

internal sealed class VerifyTwoFactorHandler(SignInFlow flow, SecondFactor secondFactor, IChallengeStore challenges)
    : ICommandHandler<VerifyTwoFactor, SignInResult>
{
    public async Task<Result<SignInResult>> HandleAsync(VerifyTwoFactor command, CancellationToken cancellationToken)
    {
        var open = await flow.OpenAsync(command.ChallengeToken, ChallengeStep.TwoFactorCode, cancellationToken);
        if (open.IsFailure)
        {
            return open.Error;
        }

        var snapshot = open.Value.Admin;
        if (!snapshot.TwoFactorEnabled)
        {
            return AdminErrors.ChallengeExpired;
        }

        var used = await secondFactor.UseAsync(snapshot, command.Code, command.RecoveryCode, cancellationToken);
        if (used.IsFailure)
        {
            return used.Error;
        }

        if (!SignInFlow.IsUnchanged(used.Value, snapshot))
        {
            return AdminErrors.ChallengeExpired;
        }

        var completed = await challenges.CompleteAsync(command.ChallengeToken, cancellationToken);
        return completed.IsSuccess
            ? await flow.ContinueAsync(used.Value, twoFactorDone: true, cancellationToken)
            : completed.Error;
    }
}
