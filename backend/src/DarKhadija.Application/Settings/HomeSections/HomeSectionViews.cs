using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings.HomeSections;

/// <summary>
/// One home section in both languages, with its settings as flat fields: those that do not belong to its type
/// are always null.
/// </summary>
/// <param name="ImageUrl">The hero and the promo band only.</param>
/// <param name="ButtonLink">The hero and the promo band only: a path on the storefront or a full https address.</param>
/// <param name="ItemCount">How many products, or reviews for the reviews section. Null for the others.</param>
/// <param name="Version">Sent back with the save; an older one is refused.</param>
public sealed record HomeSectionView(
    int Id, HomeSectionType Type, bool IsVisible, int DisplayOrder,
    string? TitleAr, string? TitleEn, string? SubtitleAr, string? SubtitleEn,
    string? ImageUrl, string? ButtonTextAr, string? ButtonTextEn, string? ButtonLink, int? ItemCount,
    string Version)
{
    internal static HomeSectionView Of(HomeSection section)
    {
        var banner = section.Config as BannerConfig;
        return new HomeSectionView(
            section.Id, section.Type, section.IsVisible, section.DisplayOrder,
            section.Title?.Ar, section.Title?.En, section.Subtitle?.Ar, section.Subtitle?.En,
            banner?.ImageUrl, banner?.Button?.TextAr, banner?.Button?.TextEn, banner?.Button?.Link,
            (section.Config as ListConfig)?.ItemCount,
            Convert.ToHexString(section.RowVersion));
    }
}

/// <summary>The home sections tab: all seven, in order, and who saved them last.</summary>
public sealed record HomeSectionsSettings(IReadOnlyList<HomeSectionView> Sections, DateTime? SavedAt, string? SavedBy);

/// <summary>A shown section, in one language. 005 adds the products and reviews it needs.</summary>
/// <inheritdoc cref="HomeSectionView"/>
public sealed record PublicHomeSection(
    HomeSectionType Type, string? Title, string? Subtitle,
    string? ImageUrl, string? ButtonText, string? ButtonLink, int? ItemCount);

public sealed record GetHomeSections : IQuery<HomeSectionsSettings>;

/// <summary>The shown sections, in order.</summary>
public sealed record ListPublicHomeSections(Language Language) : IQuery<IReadOnlyList<PublicHomeSection>>;

internal static class HomeSectionQueries
{
    public static IOrderedQueryable<HomeSection> InOrder(this IQueryable<HomeSection> sections) =>
        sections.OrderBy(section => section.DisplayOrder).ThenBy(section => section.Id);

    public static async Task<IReadOnlyList<PublicHomeSection>> ReadVisibleSectionsAsync(
        this IAppDbContext db, Language language, CancellationToken cancellationToken)
    {
        var sections = await db.HomeSections.AsNoTracking().Where(section => section.IsVisible)
            .InOrder().ToListAsync(cancellationToken);
        return
        [
            .. sections.Select(section =>
            {
                var banner = section.Config as BannerConfig;
                var button = banner?.Button;
                return new PublicHomeSection(
                    section.Type, section.Title?.In(language), section.Subtitle?.In(language),
                    banner?.ImageUrl,
                    button is null ? null : language == Language.En ? button.TextEn : button.TextAr,
                    button?.Link,
                    (section.Config as ListConfig)?.ItemCount);
            }),
        ];
    }

    public static async Task<HomeSectionsSettings> ReadHomeSectionsAsync(
        this IAppDbContext db, CancellationToken cancellationToken)
    {
        var settings = await db.SiteSettings.AsNoTracking().SingleAsync(cancellationToken);
        var names = await db.ListNamesAsync([settings.HomeSectionsSavedById], cancellationToken);
        var sections = await db.HomeSections.AsNoTracking().InOrder().ToListAsync(cancellationToken);
        return new HomeSectionsSettings(
            [.. sections.Select(HomeSectionView.Of)], settings.HomeSectionsSavedAt, names.NameOf(settings.HomeSectionsSavedById));
    }
}

internal sealed class GetHomeSectionsHandler(IAppDbContext db) : IQueryHandler<GetHomeSections, HomeSectionsSettings>
{
    public async Task<Result<HomeSectionsSettings>> HandleAsync(GetHomeSections query, CancellationToken cancellationToken) =>
        await db.ReadHomeSectionsAsync(cancellationToken);
}

internal sealed class ListPublicHomeSectionsHandler(IAppDbContext db, ICacheService cache)
    : IQueryHandler<ListPublicHomeSections, IReadOnlyList<PublicHomeSection>>
{
    private static readonly TimeSpan Expiration = TimeSpan.FromHours(1);

    public async Task<Result<IReadOnlyList<PublicHomeSection>>> HandleAsync(
        ListPublicHomeSections query, CancellationToken cancellationToken) =>
        Result.Success(await cache.GetOrCreateAsync(
            query.Language == Language.En ? "home:sections:en" : "home:sections:ar",
            token => db.ReadVisibleSectionsAsync(query.Language, token),
            [CacheTags.Home],
            Expiration,
            cancellationToken));
}
