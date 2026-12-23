using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings.Contact;
using DarKhadija.Application.Settings.Governorates;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings;

/// <summary>Everything the settings area shows, in both languages. Each tab has its own part.</summary>
public sealed record AdminSettings(
    ContactSettings Contact, IReadOnlyList<PhoneView> Phones, IReadOnlyList<SocialLinkView> SocialLinks,
    ShippingSettings Shipping, AnnouncementSettings Announcement, SeoSettings Seo);

public sealed record GetAdminSettings : IQuery<AdminSettings>;

internal sealed class GetAdminSettingsHandler(IAppDbContext db) : IQueryHandler<GetAdminSettings, AdminSettings>
{
    public async Task<Result<AdminSettings>> HandleAsync(GetAdminSettings query, CancellationToken cancellationToken) =>
        await db.ReadAdminSettingsAsync(cancellationToken);
}

internal static class AdminSettingsQueries
{
    public static async Task<AdminSettings> ReadAdminSettingsAsync(
        this IAppDbContext db, CancellationToken cancellationToken)
    {
        var settings = await db.SiteSettings.AsNoTracking().SingleAsync(cancellationToken);
        var names = await db.ListNamesAsync([settings.ContactSavedById, settings.ShippingSavedById, settings.AnnouncementSavedById, settings.SeoSavedById], cancellationToken);
        return new AdminSettings(
            ContactSettings.Of(settings, names.NameOf(settings.ContactSavedById)),
            await db.ListPhonesAsync(cancellationToken),
            await db.ListSocialLinksAsync(cancellationToken),
            new ShippingSettings(
                settings.FreeShippingThreshold?.Amount, settings.LowStockThreshold,
                settings.MaxOrderTotal?.Amount, settings.MaxOpenOrders,
                await db.ListGovernoratesAsync(cancellationToken),
                settings.ShippingVersion, settings.ShippingSavedAt, names.NameOf(settings.ShippingSavedById),
                settings.ReturnSummaryAr, settings.ReturnSummaryEn),
            AnnouncementSettings.Of(settings, names.NameOf(settings.AnnouncementSavedById)),
            SeoSettings.Of(settings, names.NameOf(settings.SeoSavedById)));
    }

    /// <summary>Who saved something, by id.</summary>
    public static Task<Dictionary<int, string>> ListNamesAsync(
        this IAppDbContext db, int?[] ids, CancellationToken cancellationToken) =>
        db.AdminUsers.Where(admin => ids.Contains(admin.Id))
            .ToDictionaryAsync(admin => admin.Id, admin => admin.FullName, cancellationToken);

    public static string? NameOf(this Dictionary<int, string> names, int? id) =>
        id is { } known ? names.GetValueOrDefault(known) : null;
}
