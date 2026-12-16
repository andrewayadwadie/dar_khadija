using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DarKhadija.Infrastructure.Persistence.Configurations;

/// <summary>
/// The versions are ordinary columns: EF Core would check all four on every save, so a save in one tab would
/// refuse a save in another. SiteSettings compares the one that matters, while the row is locked.
/// </summary>
internal sealed class SiteSettingsConfiguration : IEntityTypeConfiguration<SiteSettings>
{
    public void Configure(EntityTypeBuilder<SiteSettings> builder)
    {
        builder.Property(settings => settings.Id).ValueGeneratedNever();
        builder.ComplexProperty(settings => settings.Address, text => text.HasMaxLength(SiteSettings.MaxAddressLength));
        builder.ComplexProperty(settings => settings.WorkingHours, text => text.HasMaxLength(SiteSettings.MaxWorkingHoursLength));
        builder.Property(settings => settings.AnnouncementAr).HasMaxLength(SiteSettings.MaxAnnouncementLength);
        builder.Property(settings => settings.AnnouncementEn).HasMaxLength(SiteSettings.MaxAnnouncementLength);
        builder.ComplexProperty(settings => settings.SeoTitle, text => text.HasMaxLength(SiteSettings.MaxSeoTitleLength));
        builder.ComplexProperty(settings => settings.SeoDescription, text => text.HasMaxLength(SiteSettings.MaxSeoDescriptionLength));
    }
}

internal sealed class StorePhoneConfiguration : IEntityTypeConfiguration<StorePhone>
{
    public void Configure(EntityTypeBuilder<StorePhone> builder)
    {
        builder.ComplexProperty(phone => phone.Label, text => text.HasMaxLength(StorePhone.MaxLabelLength));
        builder.Property(phone => phone.Number).HasColumnName("NumberE164");
        builder.HasIndex(phone => phone.IsPrimaryWhatsApp).IsUnique().HasFilter("[IsPrimaryWhatsApp] = 1");
    }
}

internal static class LocalizedTextColumns
{
    /// <summary>The same limit for both languages.</summary>
    public static void HasMaxLength(this ComplexPropertyBuilder<LocalizedText> text, int length)
    {
        text.Property(value => value.Ar).HasMaxLength(length);
        text.Property(value => value.En).HasMaxLength(length);
    }
}
