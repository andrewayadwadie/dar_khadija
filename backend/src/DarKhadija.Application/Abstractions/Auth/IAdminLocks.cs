using DarKhadija.Domain.Admins;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>
/// Reads rows and holds them until the transaction ends. Whatever starts, renews or ends sessions locks
/// the admin first, so a renewal cannot slip past a reset that happens at the same moment.
/// </summary>
public interface IAdminLocks
{
    Task<AdminUser?> LockAsync(int adminId, CancellationToken cancellationToken);

    Task<IReadOnlyList<AdminUser>> LockActiveOwnersAsync(CancellationToken cancellationToken);
}
