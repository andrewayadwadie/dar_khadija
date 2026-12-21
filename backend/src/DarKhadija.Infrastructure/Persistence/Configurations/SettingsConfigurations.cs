using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence.Conventions;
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
        builder.Property(settings => settings.ReturnSummaryAr).HasMaxLength(SiteSettings.MaxReturnSummaryLength);
        builder.Property(settings => settings.ReturnSummaryEn).HasMaxLength(SiteSettings.MaxReturnSummaryLength);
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

internal sealed class ContentPageConfiguration : IEntityTypeConfiguration<ContentPage>
{
    public void Configure(EntityTypeBuilder<ContentPage> builder)
    {
        builder.Property(page => page.Key).HasMaxLength(20).IsUnicode(false);
        builder.HasIndex(page => page.Key).IsUnique();
        builder.ComplexProperty(page => page.Draft, content => Configure(content, nameof(ContentPage.Draft)));
        builder.ComplexProperty(page => page.Published, content => Configure(content, nameof(ContentPage.Published)));
    }

    /// <summary>The same columns twice: DraftTitleAr and PublishedTitleAr.</summary>
    private static void Configure(ComplexPropertyBuilder<PageContent> content, string prefix)
    {
        content.Property(page => page.TitleAr).HasMaxLength(PageContent.MaxTitleLength);
        content.Property(page => page.TitleEn).HasMaxLength(PageContent.MaxTitleLength);
        content.Property(page => page.SeoTitleAr).HasMaxLength(PageContent.MaxSeoTitleLength);
        content.Property(page => page.SeoTitleEn).HasMaxLength(PageContent.MaxSeoTitleLength);
        content.Property(page => page.SeoDescriptionAr).HasMaxLength(PageContent.MaxSeoDescriptionLength);
        content.Property(page => page.SeoDescriptionEn).HasMaxLength(PageContent.MaxSeoDescriptionLength);
        content.Property(page => page.HeroImageUrl);
        foreach (var property in content.Metadata.ComplexType.GetProperties())
        {
            property.SetColumnName(prefix + property.Name);
        }
    }
}

internal sealed class GovernorateConfiguration : IEntityTypeConfiguration<Governorate>
{
    public void Configure(EntityTypeBuilder<Governorate> builder)
    {
        builder.ComplexProperty(governorate => governorate.Name, text => text.HasMaxLength(Governorate.MaxNameLength));
    }
}

internal sealed class HomeSectionConfiguration : IEntityTypeConfiguration<HomeSection>
{
    public void Configure(EntityTypeBuilder<HomeSection> builder)
    {
        builder.HasIndex(section => section.Type).IsUnique();
        builder.ComplexProperty(section => section.Title, text => text.HasMaxLength(HomeSection.MaxTitleLength));
        builder.ComplexProperty(section => section.Subtitle, text => text.HasMaxLength(HomeSection.MaxSubtitleLength));
        builder.Property(section => section.Config).HasColumnName("ConfigJson")
            .HasConversion<HomeSectionConfigConverter>();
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
