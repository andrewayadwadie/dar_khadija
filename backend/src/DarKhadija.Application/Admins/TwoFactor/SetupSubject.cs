using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Admins.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.TwoFactor;

internal static class SetupSubject
{
    /// <summary>Setup is done either while signed in or as the last step of signing in.</summary>
    public static async Task<Result<AdminUser>> ReadSetupSubjectAsync(
        this IAppDbContext db, ICurrentAdmin current, SignInFlow flow, string? challengeToken,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(challengeToken))
        {
            return await db.ReadCurrentAsync(current, cancellationToken);
        }

        var open = await flow.OpenAsync(challengeToken, ChallengeStep.TwoFactorSetup, cancellationToken);
        return open.IsSuccess ? open.Value.Admin : open.Error;
    }
}
