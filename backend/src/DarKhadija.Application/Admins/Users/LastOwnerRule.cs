using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;

namespace DarKhadija.Application.Admins.Users;

internal static class LastOwnerRule
{
    /// <summary>
    /// True when no active Owner would be left without this admin. It holds every active Owner until the
    /// transaction ends, so two requests at once cannot remove the last two.
    /// </summary>
    public static async Task<bool> IsLastOwnerAsync(
        this IAdminLocks locks, int adminId, CancellationToken cancellationToken) =>
        await locks.LockActiveOwnersAsync(cancellationToken) is [var only] && only.Id == adminId;
}
