using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Application.Admins;

/// <summary>Audit entries for what is not a plain change of data. Saved with the command.</summary>
internal sealed class SecurityLog(IAppDbContext db, ICurrentAdmin current, IClock clock)
{
    /// <param name="adminId">The account it happened to.</param>
    /// <param name="byAdminId">Who did it; null for a command run on the server.</param>
    public void Add(AuditCategory category, string action, int adminId, int? byAdminId) =>
        db.AuditLogs.Add(new AuditLog(
            category, action, nameof(AdminUser), adminId.ToString(System.Globalization.CultureInfo.InvariantCulture),
            byAdminId, current.Ip, clock.UtcNow));
}
