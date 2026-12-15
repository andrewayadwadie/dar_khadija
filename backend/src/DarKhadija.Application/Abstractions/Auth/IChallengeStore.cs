using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>What is still missing before an admin is signed in.</summary>
public enum ChallengeStep
{
    TwoFactorCode,
    NewPassword,
    TwoFactorSetup,
}

/// <summary>A correct password was given and one more step is open.</summary>
/// <param name="PasswordStamp">Changes with the password, so a reset ends every open step.</param>
/// <param name="TwoFactorDone">The code was already given, so later steps do not ask again.</param>
public sealed record Challenge(int AdminId, ChallengeStep Step, string PasswordStamp, bool TwoFactorDone);

/// <summary>Open sign-in steps. Each lives 5 minutes and completes once.</summary>
public interface IChallengeStore
{
    Task<string> IssueAsync(Challenge challenge, CancellationToken cancellationToken);

    /// <summary>Leaves the challenge open, so a mistyped code can be tried again.</summary>
    Task<Result<Challenge>> FindAsync(string token, ChallengeStep step, CancellationToken cancellationToken);

    /// <summary>Fails when another request completed it first.</summary>
    Task<Result<bool>> CompleteAsync(string token, CancellationToken cancellationToken);
}
