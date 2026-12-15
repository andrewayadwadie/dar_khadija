using System.Linq.Expressions;
using DarKhadija.Domain.Admins;

namespace DarKhadija.Application.Admins.Users;

/// <summary>An admin as the Owner sees her.</summary>
public sealed record AdminDetails(
    int Id,
    string Email,
    string FullName,
    AdminRole Role,
    bool IsActive,
    bool MustChangePassword,
    bool TwoFactorEnabled,
    DateTime? LastLoginAt,
    DateTime CreatedAt)
{
    internal static readonly Expression<Func<AdminUser, AdminDetails>> FromAdmin = admin => new AdminDetails(
        admin.Id, admin.Email, admin.FullName, admin.Role, admin.IsActive, admin.MustChangePassword,
        admin.TwoFactorEnabled, admin.LastLoginAt, admin.CreatedAt);

    private static readonly Func<AdminUser, AdminDetails> Map = FromAdmin.Compile();

    internal static AdminDetails Of(AdminUser admin) => Map(admin);
}
