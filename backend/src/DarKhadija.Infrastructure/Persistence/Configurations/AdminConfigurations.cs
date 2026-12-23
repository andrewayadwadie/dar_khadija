using DarKhadija.Application.Admins;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

internal sealed class AdminUserConfiguration : IEntityTypeConfiguration<AdminUser>
{
    public void Configure(EntityTypeBuilder<AdminUser> builder)
    {
        builder.Property(admin => admin.Email).HasMaxLength(AdminRules.MaxEmailLength);
        builder.HasIndex(admin => admin.Email).IsUnique();
        builder.Property(admin => admin.FullName).HasMaxLength(AdminRules.MaxNameLength);
        builder.Property(admin => admin.PasswordHash).HasMaxLength(256).IsUnicode(false);
        builder.Property(admin => admin.TwoFactorSecretProtected).HasMaxLength(256).IsUnicode(false);
        builder.PrimitiveCollection(admin => admin.RecoveryCodeHashes).HasColumnName("RecoveryCodesHashJson")
            .HasMaxLength(1000).IsUnicode(false);
        builder.Property(admin => admin.PreferredLocale).HasMaxLength(2).IsUnicode(false);
        builder.Property(admin => admin.PreferredTheme).HasMaxLength(5).IsUnicode(false);
    }
}

internal sealed class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> builder)
    {
        builder.ConfigureSessionColumns();
        builder.HasOne<AdminUser>().WithMany().HasForeignKey(token => token.AdminUserId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> builder)
    {
        builder.Property(entry => entry.Action).HasMaxLength(100);
        builder.Property(entry => entry.EntityType).HasMaxLength(100).IsUnicode(false);
        builder.Property(entry => entry.EntityId).HasMaxLength(64).IsUnicode(false);
        builder.Property(entry => entry.Ip).HasMaxLength(ColumnLengths.Ip).IsUnicode(false);
        builder.HasIndex(entry => entry.CreatedAt).IsDescending();
        builder.HasIndex(entry => new { entry.Category, entry.CreatedAt });
        builder.HasIndex(entry => new { entry.EntityType, entry.EntityId });
        builder.HasIndex(entry => new { entry.AdminUserId, entry.CreatedAt });
        builder.HasOne<AdminUser>().WithMany().HasForeignKey(entry => entry.AdminUserId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class SecuritySettingsConfiguration : IEntityTypeConfiguration<SecuritySettings>
{
    public void Configure(EntityTypeBuilder<SecuritySettings> builder) =>
        builder.Property(settings => settings.Id).ValueGeneratedNever();
}

/// <summary>The columns that admins' and customers' tokens share.</summary>
internal static class SessionTokenColumns
{
    private const int HashLength = 64;

    public static void ConfigureSessionColumns<T>(this EntityTypeBuilder<T> builder)
        where T : SessionToken
    {
        builder.Property(token => token.TokenHash).HasMaxLength(HashLength).IsFixedLength().IsUnicode(false);
        builder.HasIndex(token => token.TokenHash).IsUnique();
        builder.Property(token => token.ReplacedByTokenHash).HasMaxLength(HashLength).IsFixedLength().IsUnicode(false);
        builder.HasIndex(token => token.FamilyId);
        builder.HasIndex(token => token.SessionExpiresAt);
        builder.Property(token => token.CreatedByIp).HasMaxLength(ColumnLengths.Ip).IsUnicode(false);
        builder.Property(token => token.UserAgent).HasMaxLength(SessionToken.MaxUserAgentLength);
    }
}

internal static class ColumnLengths
{
    /// <summary>The longest text form of an IPv6 address.</summary>
    public const int Ip = 45;
}
