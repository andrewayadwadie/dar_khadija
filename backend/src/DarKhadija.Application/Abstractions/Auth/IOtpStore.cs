using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions.Auth;

/// <param name="CustomerId">Who asked for the code while signed in. Null when signing in.</param>
public sealed record OtpChallenge(PhoneNumber Phone, OtpPurpose Purpose, int? CustomerId);

/// <param name="Code">Only for the message to her phone, never for an answer or a log.</param>
public sealed record IssuedOtp(string ChallengeId, string Code);

/// <summary>
/// Sent codes, kept only as hashes. Each belongs to the request that asked for it, so a stranger who knows her
/// number cannot use up the tries of her code.
/// </summary>
public interface IOtpStore
{
    Task<IssuedOtp> IssueAsync(OtpChallenge challenge, CancellationToken cancellationToken);

    /// <summary>Counts a wrong try. A right code works once, and only for its purpose and its customer.</summary>
    /// <returns>The phone that the code proves to be hers.</returns>
    Task<Result<PhoneNumber>> CheckAsync(
        string challengeId, string code, OtpPurpose purpose, int? customerId, CancellationToken cancellationToken);
}
