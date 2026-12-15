using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.Recovery;

/// <summary>Server command only, for an Owner who lost her phone and her recovery codes (FR-011).</summary>
public sealed record DisableTwoFactorFromServer(string Email) : ICommand<Unit>;

internal sealed class DisableTwoFactorFromServerHandler(IAppDbContext db, IAdminLocks locks, AccountRecovery recovery)
    : ICommandHandler<DisableTwoFactorFromServer, Unit>
{
    public async Task<Result<Unit>> HandleAsync(DisableTwoFactorFromServer command, CancellationToken cancellationToken)
    {
        if (await db.FindIdByEmailAsync(command.Email, cancellationToken) is not { } id
            || await locks.LockAsync(id, cancellationToken) is not { } admin)
        {
            return AdminErrors.NotFound;
        }

        if (await recovery.TurnOffTwoFactorAsync(admin, byAdminId: null, cancellationToken) is { } error)
        {
            return error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return new Unit();
    }
}
