using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Admins.Auth;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.TwoFactor;

/// <summary>Creates a new key. Nothing changes for signing in until the first code confirms it.</summary>
/// <param name="ChallengeToken">Only while signing in, when every admin needs two-factor sign-in.</param>
public sealed record BeginTwoFactorSetup(string? ChallengeToken = null) : ICommand<TwoFactorKey>;

/// <param name="Key">To type into the app when the image cannot be scanned.</param>
/// <param name="OtpAuthUri">What the image contains.</param>
/// <param name="QrImage">A PNG as a data address.</param>
public sealed record TwoFactorKey(string Key, string OtpAuthUri, string QrImage);

internal sealed class BeginTwoFactorSetupHandler(
    IAppDbContext db, ICurrentAdmin current, SignInFlow flow, ITotpService totp)
    : ICommandHandler<BeginTwoFactorSetup, TwoFactorKey>
{
    public async Task<Result<TwoFactorKey>> HandleAsync(BeginTwoFactorSetup command, CancellationToken cancellationToken)
    {
        var subject = await db.ReadSetupSubjectAsync(current, flow, command.ChallengeToken, cancellationToken);
        if (subject.IsFailure)
        {
            return subject.Error;
        }

        var locked = await flow.LockAsync(subject.Value, cancellationToken);
        if (locked.IsFailure)
        {
            return locked.Error;
        }

        var admin = locked.Value;
        var secret = totp.CreateSecret(admin);
        if (admin.BeginTwoFactorSetup(secret.Protected) is { IsFailure: true } refused)
        {
            return refused.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return new TwoFactorKey(secret.Key, secret.Address, secret.QrImage);
    }
}
