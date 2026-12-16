using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings.Contact;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings;

/// <summary>Everything the settings area shows, in both languages. Each tab has its own part.</summary>
public sealed record AdminSettings(
    ContactSettings Contact, IReadOnlyList<PhoneView> Phones, IReadOnlyList<SocialLinkView> SocialLinks);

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
        var savedBy = await db.AdminUsers.Where(admin => admin.Id == settings.ContactSavedById)
            .Select(admin => admin.FullName).SingleOrDefaultAsync(cancellationToken);
        return new AdminSettings(
            ContactSettings.Of(settings, savedBy),
            await db.ListPhonesAsync(cancellationToken),
            await db.ListSocialLinksAsync(cancellationToken));
    }
}
