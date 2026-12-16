using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.Recovery;

/// <summary>Server command only, for when no Owner can sign in (FR-014).</summary>
public sealed record ResetPasswordFromServer(string Email, string TemporaryPassword) : ICommand<Unit>;

internal sealed class ResetPasswordFromServerHandler(IAppDbContext db, IAdminLocks locks, AccountRecovery recovery)
    : ICommandHandler<ResetPasswordFromServer, Unit>
{
    public async Task<Result<Unit>> HandleAsync(ResetPasswordFromServer command, CancellationToken cancellationToken)
    {
        if (await db.FindIdByEmailAsync(command.Email, cancellationToken) is not { } id
            || await locks.LockAsync(id, cancellationToken) is not { } admin)
        {
            return AdminErrors.NotFound;
        }

        if (await recovery.ResetPasswordAsync(admin, command.TemporaryPassword, byAdminId: null, cancellationToken) is { } error)
        {
            return error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return new Unit();
    }
}
