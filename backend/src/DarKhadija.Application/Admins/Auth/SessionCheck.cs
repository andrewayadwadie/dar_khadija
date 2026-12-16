using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Admins;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Auth;

/// <summary>
/// Runs on every admin request, so a deactivated admin or an ended session is refused at once instead of
/// when the access token expires. Not a query, because those are logged one by one.
/// </summary>
public sealed class SessionCheck(IAppDbContext db, IClock clock)
{
    /// <returns>The role she has now, or null when the session may not continue.</returns>
    public Task<AdminRole?> FindRoleAsync(int adminId, Guid sessionId, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        return db.AdminUsers
            .Where(admin => admin.Id == adminId && admin.IsActive && db.RefreshTokens.Any(token =>
                token.FamilyId == sessionId && token.AdminUserId == adminId
                && token.RevokedAt == null && token.ExpiresAt > now))
            .Select(admin => (AdminRole?)admin.Role)
            .SingleOrDefaultAsync(cancellationToken);
    }
}
