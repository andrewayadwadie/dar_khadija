using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;

namespace DarKhadija.Application.Admins.Profile;

/// <summary>The signed-in admin as the dashboard needs it.</summary>
public sealed record AdminProfile(
    int Id,
    string FullName,
    string Email,
    AdminRole Role,
    IReadOnlyList<string> Permissions,
    bool TwoFactorEnabled,
    string? PreferredLocale,
    string? PreferredTheme)
{
    internal static AdminProfile Of(AdminUser admin) => new(
        admin.Id, admin.FullName, admin.Email, admin.Role, Abstractions.Auth.Permissions.Of(admin.Role),
        admin.TwoFactorEnabled, admin.PreferredLocale, admin.PreferredTheme);
}
