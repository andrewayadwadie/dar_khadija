using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.Users;

/// <summary>For an admin who lost her phone and her recovery codes (FR-011).</summary>
public sealed record ResetAdminTwoFactor(int Id) : ICommand<Unit>;

internal sealed class ResetAdminTwoFactorHandler(
    IAppDbContext db, ICurrentAdmin current, IAdminLocks locks, AccountRecovery recovery)
    : ICommandHandler<ResetAdminTwoFactor, Unit>
{
    public async Task<Result<Unit>> HandleAsync(ResetAdminTwoFactor command, CancellationToken cancellationToken)
    {
        if (command.Id == current.Id)
        {
            return AdminErrors.OwnAccount;
        }

        if (await locks.LockAsync(command.Id, cancellationToken) is not { } admin)
        {
            return AdminErrors.NotFound;
        }

        if (await recovery.TurnOffTwoFactorAsync(admin, current.Id, cancellationToken) is { } error)
        {
            return error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return new Unit();
    }
}
