using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins;

internal static class AdminQueries
{
    /// <summary>The signed-in admin, read without a lock so the security journal can still write to her row.</summary>
    public static async Task<Result<AdminUser>> ReadCurrentAsync(
        this IAppDbContext db, ICurrentAdmin current, CancellationToken cancellationToken) =>
        current.Id is { } id
        && await db.AdminUsers.AsNoTracking().SingleOrDefaultAsync(admin => admin.Id == id, cancellationToken) is { } found
            ? found
            : AdminErrors.SessionEnded;

    public static Task<int?> FindIdByEmailAsync(
        this IAppDbContext db, string email, CancellationToken cancellationToken)
    {
        var normalized = AdminUser.NormalizeEmail(email);
        return db.AdminUsers.Where(admin => admin.Email == normalized)
            .Select(admin => (int?)admin.Id).SingleOrDefaultAsync(cancellationToken);
    }

    public static Task<bool> IsTwoFactorRequiredAsync(this IAppDbContext db, CancellationToken cancellationToken) =>
        db.SecuritySettings.AnyAsync(
            settings => settings.Id == SecuritySettings.SingleId && settings.RequireTwoFactorForAdmins, cancellationToken);
}
