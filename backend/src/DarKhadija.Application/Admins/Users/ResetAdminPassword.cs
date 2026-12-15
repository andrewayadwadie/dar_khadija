using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.Users;

/// <summary>Sets a temporary password, ends every session and clears a lockout.</summary>
public sealed record ResetAdminPassword(int Id, string TemporaryPassword) : ICommand<Unit>;

internal sealed class ResetAdminPasswordHandler(
    IAppDbContext db, ICurrentAdmin current, IAdminLocks locks, AccountRecovery recovery)
    : ICommandHandler<ResetAdminPassword, Unit>
{
    public async Task<Result<Unit>> HandleAsync(ResetAdminPassword command, CancellationToken cancellationToken)
    {
        if (command.Id == current.Id)
        {
            return AdminErrors.OwnAccount;
        }

        if (await locks.LockAsync(command.Id, cancellationToken) is not { } admin)
        {
            return AdminErrors.NotFound;
        }

        if (await recovery.ResetPasswordAsync(admin, command.TemporaryPassword, current.Id, cancellationToken) is { } error)
        {
            return error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return new Unit();
    }
}
