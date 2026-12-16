using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;

namespace DarKhadija.Application.Admins.Profile;

/// <summary>The signed-in admin as the dashboard needs it.</summary>
/// <param name="TwoFactorEnabledAt">Null while two-factor sign-in is off, and when not known.</param>
/// <param name="RecoveryCodesLeft">Null while two-factor sign-in is off.</param>
/// <param name="PasswordChangedAt">Null when not known.</param>
public sealed record AdminProfile(
    int Id,
    string FullName,
    string Email,
    AdminRole Role,
    IReadOnlyList<string> Permissions,
    bool TwoFactorEnabled,
    DateTime? TwoFactorEnabledAt,
    int? RecoveryCodesLeft,
    DateTime? PasswordChangedAt,
    string? PreferredLocale,
    string? PreferredTheme)
{
    internal static AdminProfile Of(AdminUser admin) => new(
        admin.Id, admin.FullName, admin.Email, admin.Role, Abstractions.Auth.Permissions.Of(admin.Role),
        admin.TwoFactorEnabled, admin.TwoFactorEnabledAt,
        admin.TwoFactorEnabled ? admin.RecoveryCodeHashes.Count : null,
        admin.PasswordChangedAt, admin.PreferredLocale, admin.PreferredTheme);
}
