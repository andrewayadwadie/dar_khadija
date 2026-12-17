using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Settings;

/// <summary>
/// The store's settings: one row, inserted by its migration. Each tab of the dashboard has its own version,
/// so two admins conflict only when they change the same tab.
/// </summary>
public sealed class SiteSettings() : AuditableEntity<int>(SingleId), IAudited
{
    public const int SingleId = 1;

    public const int MaxAddressLength = 300;
    public const int MaxWorkingHoursLength = 200;
    public const int MaxAnnouncementLength = 200;
    public const int MaxSeoTitleLength = 70;
    public const int MaxSeoDescriptionLength = 200;

    public const int MinLowStockThreshold = 1;

    public const int MaxLowStockThreshold = 50;

    /// <summary>Receives messages from the contact form. Never shown to shoppers.</summary>
    public EmailAddress? BrandEmail { get; private set; }

    public LocalizedText? Address { get; private set; }

    public WebAddress? MapUrl { get; private set; }

    public LocalizedText? WorkingHours { get; private set; }

    /// <summary>Stock below this is shown as low.</summary>
    public byte LowStockThreshold { get; private set; } = 5;

    /// <summary>Null when no order ships free.</summary>
    public Money? FreeShippingThreshold { get; private set; }

    /// <summary>Two texts and not a LocalizedText, because an inactive announcement may be half written.</summary>
    public string? AnnouncementAr { get; private set; }

    public string? AnnouncementEn { get; private set; }

    public WebAddress? AnnouncementUrl { get; private set; }

    public bool AnnouncementActive { get; private set; }

    public DateTime? AnnouncementStartsAt { get; private set; }

    public DateTime? AnnouncementEndsAt { get; private set; }

    public LocalizedText? SeoTitle { get; private set; }

    public LocalizedText? SeoDescription { get; private set; }

    public WebAddress? DefaultOgImageUrl { get; private set; }

    [NotAudited]
    public int ContactVersion { get; private set; } = 1;

    /// <summary>Null until the contact tab is saved for the first time.</summary>
    [NotAudited]
    public DateTime? ContactSavedAt { get; private set; }

    [NotAudited]
    public int? ContactSavedById { get; private set; }

    [NotAudited]
    public int ShippingVersion { get; private set; } = 1;

    /// <inheritdoc cref="ContactSavedAt"/>
    [NotAudited]
    public DateTime? ShippingSavedAt { get; private set; }

    [NotAudited]
    public int? ShippingSavedById { get; private set; }

    [NotAudited]
    public int AnnouncementVersion { get; private set; } = 1;

    [NotAudited]
    public int SeoVersion { get; private set; } = 1;

    /// <inheritdoc cref="ContactSavedAt"/>
    [NotAudited]
    public DateTime? SeoSavedAt { get; private set; }

    [NotAudited]
    public int? SeoSavedById { get; private set; }

    /// <param name="version">The version the admin was looking at. An older one is refused.</param>
    /// <param name="savedById">Shown to the next admin, who may be saving over this.</param>
    public Result UpdateContact(
        int version, EmailAddress? brandEmail, LocalizedText? address, WebAddress? mapUrl, LocalizedText? workingHours,
        int? savedById, DateTime savedAt)
    {
        if (version != ContactVersion)
        {
            return SettingsErrors.OldVersion;
        }

        BrandEmail = brandEmail;
        Address = address;
        MapUrl = mapUrl;
        WorkingHours = workingHours;
        ContactVersion++;
        ContactSavedById = savedById;
        ContactSavedAt = savedAt;
        return Result.Success();
    }

    /// <inheritdoc cref="UpdateContact"/>
    /// <param name="freeShippingThreshold">More than zero, or null when no order ships free.</param>
    public Result UpdateShipping(
        int version, Money? freeShippingThreshold, byte lowStockThreshold, int? savedById, DateTime savedAt)
    {
        if (version != ShippingVersion)
        {
            return SettingsErrors.OldVersion;
        }

        if (lowStockThreshold is < MinLowStockThreshold or > MaxLowStockThreshold)
        {
            return SettingsErrors.Invalid(
                "lowStockThreshold", $"From {MinLowStockThreshold} to {MaxLowStockThreshold}.");
        }

        if (freeShippingThreshold is { Amount: 0 })
        {
            return SettingsErrors.Invalid("freeShippingThreshold", "More than zero, or empty for none.");
        }

        FreeShippingThreshold = freeShippingThreshold;
        LowStockThreshold = lowStockThreshold;
        ShippingVersion++;
        ShippingSavedById = savedById;
        ShippingSavedAt = savedAt;
        return Result.Success();
    }

    /// <inheritdoc cref="UpdateContact"/>
    public Result UpdateSeo(
        int version, LocalizedText? title, LocalizedText? description, WebAddress? defaultImageUrl,
        int? savedById, DateTime savedAt)
    {
        if (version != SeoVersion)
        {
            return SettingsErrors.OldVersion;
        }

        SeoTitle = title;
        SeoDescription = description;
        DefaultOgImageUrl = defaultImageUrl;
        SeoVersion++;
        SeoSavedById = savedById;
        SeoSavedAt = savedAt;
        return Result.Success();
    }
}
