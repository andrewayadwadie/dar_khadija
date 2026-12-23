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
    public const int MaxReturnSummaryLength = 300;
    public const string ReturnSummaryValidationMessage = "Use plain text, at most 300 characters.";

    public const int MaxAnnouncementLength = 200;
    public const int MaxSeoTitleLength = 70;
    public const int MaxSeoDescriptionLength = 200;

    public const int MinLowStockThreshold = 1;

    public const int MaxLowStockThreshold = 50;

    public const int MinOpenOrders = 1;

    public const int MostOpenOrders = 20;

    /// <summary>Receives messages from the contact form. Never shown to shoppers.</summary>
    public EmailAddress? BrandEmail { get; private set; }

    public LocalizedText? Address { get; private set; }

    public WebAddress? MapUrl { get; private set; }

    public LocalizedText? WorkingHours { get; private set; }

    /// <summary>Stock below this is shown as low.</summary>
    public byte LowStockThreshold { get; private set; } = 5;

    /// <summary>Null when no order ships free.</summary>
    public Money? FreeShippingThreshold { get; private set; }

    /// <summary>The most an order may cost with shipping (011, FR-011). Null for no maximum.</summary>
    public Money? MaxOrderTotal { get; private set; } = Money.Create(20_000).Value;

    /// <summary>How many orders of one customer may be on their way at once (011, FR-011a).</summary>
    public byte MaxOpenOrders { get; private set; } = 3;

    /// <summary>Optional plain text for the product page, set independently in each language.</summary>
    public string? ReturnSummaryAr { get; private set; }

    public string? ReturnSummaryEn { get; private set; }

    /// <summary>Two texts and not a LocalizedText, because an inactive announcement may be half written.</summary>
    public string? AnnouncementAr { get; private set; }

    public string? AnnouncementEn { get; private set; }

    /// <summary>Where the bar leads, if anywhere.</summary>
    public SiteLink? AnnouncementUrl { get; private set; }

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

    /// <inheritdoc cref="ContactSavedAt"/>
    [NotAudited]
    public DateTime? AnnouncementSavedAt { get; private set; }

    [NotAudited]
    public int? AnnouncementSavedById { get; private set; }

    /// <summary>The home sections have row versions of their own; this is only who saved them last.</summary>
    [NotAudited]
    public DateTime? HomeSectionsSavedAt { get; private set; }

    [NotAudited]
    public int? HomeSectionsSavedById { get; private set; }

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
    /// <param name="maxOrderTotal">More than zero, or null for no maximum.</param>
    public Result UpdateShipping(
        int version, Money? freeShippingThreshold, byte lowStockThreshold, Money? maxOrderTotal, byte maxOpenOrders,
        int? savedById, DateTime savedAt,
        string? returnSummaryAr = null, string? returnSummaryEn = null)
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

        if (maxOrderTotal is { Amount: 0 })
        {
            return SettingsErrors.Invalid("maxOrderTotal", "More than zero, or empty for none.");
        }

        if (maxOpenOrders is < MinOpenOrders or > MostOpenOrders)
        {
            return SettingsErrors.Invalid("maxOpenOrders", $"From {MinOpenOrders} to {MostOpenOrders}.");
        }

        var invalid = new[] { (Field: "returnSummaryAr", Text: returnSummaryAr), (Field: "returnSummaryEn", Text: returnSummaryEn) }
            .Where(summary => !IsValidReturnSummary(summary.Text)).Select(summary => summary.Field).ToList();
        if (invalid.Count > 0)
        {
            return SettingsErrors.Invalid(invalid, ReturnSummaryValidationMessage);
        }

        ReturnSummaryAr = Trimmed(returnSummaryAr);
        ReturnSummaryEn = Trimmed(returnSummaryEn);
        FreeShippingThreshold = freeShippingThreshold;
        LowStockThreshold = lowStockThreshold;
        MaxOrderTotal = maxOrderTotal;
        MaxOpenOrders = maxOpenOrders;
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

    /// <inheritdoc cref="UpdateContact"/>
    /// <remarks>
    /// An inactive announcement may be half written. An active one needs a text in both languages; its dates
    /// are optional, and the end comes after the start.
    /// </remarks>
    public Result UpdateAnnouncement(
        int version, string? textAr, string? textEn, SiteLink? link, bool isActive, DateTime? startsAt, DateTime? endsAt,
        int? savedById, DateTime savedAt)
    {
        if (version != AnnouncementVersion)
        {
            return SettingsErrors.OldVersion;
        }

        (textAr, textEn) = (Trimmed(textAr), Trimmed(textEn));
        var tooLong = new[] { ("textAr", textAr), ("textEn", textEn) }
            .Where(text => text.Item2?.Length > MaxAnnouncementLength).Select(text => text.Item1).ToList();
        if (tooLong.Count > 0)
        {
            return SettingsErrors.Invalid(tooLong, $"At most {MaxAnnouncementLength} characters.");
        }

        var missing = new[] { ("textAr", textAr), ("textEn", textEn) }
            .Where(text => text.Item2 is null).Select(text => text.Item1).ToList();
        if (isActive && missing.Count > 0)
        {
            return SettingsErrors.Invalid(missing, "Needed before the announcement can be shown.");
        }

        if (startsAt is not null && endsAt is not null && endsAt <= startsAt)
        {
            return SettingsErrors.Invalid("endsAt", "The end comes after the start.");
        }

        AnnouncementAr = textAr;
        AnnouncementEn = textEn;
        AnnouncementUrl = link;
        AnnouncementActive = isActive;
        AnnouncementStartsAt = startsAt;
        AnnouncementEndsAt = endsAt;
        AnnouncementVersion++;
        AnnouncementSavedById = savedById;
        AnnouncementSavedAt = savedAt;
        return Result.Success();
    }

    /// <summary>Shown to the next admin who opens the home sections.</summary>
    public void HomeSectionsSaved(int? savedById, DateTime savedAt)
    {
        HomeSectionsSavedById = savedById;
        HomeSectionsSavedAt = savedAt;
    }

    public static bool IsValidReturnSummary(string? text) =>
        Trimmed(text) is not { } summary || (summary.Length <= MaxReturnSummaryLength && !summary.Contains('<'));

    private static string? Trimmed(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();
}
