using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.Users;

/// <summary>Deactivating ends every session of the admin at once.</summary>
public sealed record SetAdminActive(int Id, bool IsActive) : ICommand<AdminDetails>;

internal sealed class SetAdminActiveHandler(IAppDbContext db, IAdminLocks locks, SessionService sessions)
    : ICommandHandler<SetAdminActive, AdminDetails>
{
    public async Task<Result<AdminDetails>> HandleAsync(SetAdminActive command, CancellationToken cancellationToken)
    {
        if (!command.IsActive && await locks.IsLastOwnerAsync(command.Id, cancellationToken))
        {
            return AdminErrors.LastOwner;
        }

        if (await locks.LockAsync(command.Id, cancellationToken) is not { } admin)
        {
            return AdminErrors.NotFound;
        }

        admin.SetActive(command.IsActive);
        if (!command.IsActive)
        {
            await sessions.EndAllAsync(admin.Id, RevokeReason.Deactivated, cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
        return AdminDetails.Of(admin);
    }
}
