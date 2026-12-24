using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings.Contact;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings;

/// <summary>
/// What every page of the storefront needs, in one language. Anyone can read it, so the brand email must
/// never be added.
/// </summary>
/// <param name="WhatsApp">The primary WhatsApp number. Null hides the floating button.</param>
/// <param name="PublishedPages">The keys of the content pages that shoppers can open.</param>
/// <param name="Announcement">Null when the bar is off, or outside its dates.</param>
/// <param name="FreeShippingThreshold">From this subtotal before discounts, shipping is free. Null: never.</param>
/// <param name="LowStockThreshold">Stock below this is shown as low.</param>
public sealed record PublicSettings(
    string BrandName,
    string? WhatsApp,
    IReadOnlyList<PublicPhone> Phones,
    string? Address,
    string? MapUrl,
    string? WorkingHours,
    IReadOnlyList<PublicSocialLink> SocialLinks,
    IReadOnlyList<string> PublishedPages,
    PublicAnnouncement? Announcement,
    decimal? FreeShippingThreshold,
    int LowStockThreshold,
    SeoDefaults SeoDefaults);

/// <param name="Link">A path on the storefront or a full https address. Null: the bar is not a link.</param>
public sealed record PublicAnnouncement(string Text, string? Link);

/// <summary>
/// What the cache keeps: the settings without the announcement, and the announcement with its dates, which
/// are checked at every read.
/// </summary>
public sealed record CachedPublicSettings(PublicSettings Settings, ScheduledAnnouncement? Announcement);

public sealed record ScheduledAnnouncement(string Text, string? Link, DateTime? StartsAt, DateTime? EndsAt);

public sealed record PublicPhone(string Label, string Number, bool IsWhatsApp);

public sealed record PublicSocialLink(SocialPlatform Platform, string Url);

/// <summary>For pages that have no title, description or picture of their own.</summary>
public sealed record SeoDefaults(string? Title, string? Description, string? ImageUrl);

public sealed record GetPublicSettings(Language Language) : IQuery<PublicSettings>;

internal sealed class GetPublicSettingsHandler(IAppDbContext db, ICacheService cache, IClock clock)
    : IQueryHandler<GetPublicSettings, PublicSettings>
{
    private static readonly TimeSpan Expiration = TimeSpan.FromHours(1);

    private static readonly LocalizedText BrandName = LocalizedText.Create("دار خديجة", "Dar Khadija", 50).Value;

    public async Task<Result<PublicSettings>> HandleAsync(GetPublicSettings query, CancellationToken cancellationToken)
    {
        var cached = await cache.GetOrCreateAsync(
            query.Language == Language.En ? "settings:public:en" : "settings:public:ar",
            token => ReadAsync(query.Language, token),
            [CacheTags.Settings],
            Expiration,
            cancellationToken);

        return cached.Settings with
        {
            Announcement = cached.Announcement is { } announcement
                && new AnnouncementWindow(announcement.StartsAt, announcement.EndsAt).Contains(clock.UtcNow)
                    ? new PublicAnnouncement(announcement.Text, announcement.Link)
                    : null,
        };
    }

    private async Task<CachedPublicSettings> ReadAsync(Language language, CancellationToken cancellationToken)
    {
        var settings = await db.SiteSettings.AsNoTracking().SingleAsync(cancellationToken);
        var phones = await db.StorePhones.AsNoTracking().InOrder().ToListAsync(cancellationToken);
        var links = await db.SocialLinks.AsNoTracking().Where(link => link.IsActive)
            .InOrder().ToListAsync(cancellationToken);
        var pages = await db.ContentPages.Where(page => page.PublishedAt != null)
            .OrderBy(page => page.Id).Select(page => page.Key).ToListAsync(cancellationToken);

        var announcement = settings.AnnouncementActive
            ? new ScheduledAnnouncement(
                (language == Language.En ? settings.AnnouncementEn : settings.AnnouncementAr)!,
                settings.AnnouncementUrl?.Value, settings.AnnouncementStartsAt, settings.AnnouncementEndsAt)
            : null;

        return new CachedPublicSettings(new PublicSettings(
            BrandName.In(language),
            phones.Find(phone => phone.IsPrimaryWhatsApp)?.Number.Value,
            [.. phones.Select(phone => new PublicPhone(phone.Label.In(language), phone.Number.Value, phone.IsWhatsApp))],
            settings.Address?.In(language),
            settings.MapUrl?.Value,
            settings.WorkingHours?.In(language),
            [.. links.Select(link => new PublicSocialLink(link.Platform, link.Url.Value))],
            pages,
            null,
            settings.FreeShippingThreshold?.Amount,
            settings.LowStockThreshold,
            new SeoDefaults(
                settings.SeoTitle?.In(language), settings.SeoDescription?.In(language), settings.DefaultOgImageUrl?.Value)),
            announcement);
    }
}
