using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings.HomeSections;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Storefront.Home;

public sealed record GetHome(Language Language) : IQuery<HomeView>;

internal sealed class GetHomeHandler(IAppDbContext db, ICacheService cache) : IQueryHandler<GetHome, HomeView>
{
    public async Task<Result<HomeView>> HandleAsync(GetHome query, CancellationToken cancellationToken) =>
        await cache.GetOrCreateAsync(
            query.Language == Language.En ? "home:en" : "home:ar",
            token => ReadAsync(query.Language, token),
            [CacheTags.Home, CacheTags.Catalog, CacheTags.BestSellers, CacheTags.Settings],
            TimeSpan.FromMinutes(10),
            cancellationToken);

    private async Task<HomeView> ReadAsync(Language language, CancellationToken cancellationToken)
    {
        var sections = await db.ReadVisibleSectionsAsync(language, cancellationToken);
        var content = new List<HomeSectionContent>();
        foreach (var section in sections)
        {
            // List sections are omitted until they have data to show.
            if (section.Type is HomeSectionType.Hero or HomeSectionType.Newsletter
                || (section.Type == HomeSectionType.PromoBand && !string.IsNullOrWhiteSpace(section.Title)))
            {
                content.Add(new HomeSectionContent(section.Type, section.Title, section.Subtitle,
                    section.ImageUrl, section.ButtonText, section.ButtonLink));
            }
        }

        return new HomeView(content);
    }
}
