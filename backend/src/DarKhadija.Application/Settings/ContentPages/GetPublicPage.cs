using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings.ContentPages;

/// <summary>The published copy of a page in one language. Never the draft.</summary>
/// <param name="BodyHtml">Cleaned when it was saved: headings, paragraphs, lists, emphasis, links and pictures.</param>
public sealed record PublicPage(
    string Key, string Title, string BodyHtml, string? HeroImageUrl, string? SeoTitle, string? SeoDescription,
    DateTime PublishedAt);

public sealed record GetPublicPage(string Key, Language Language) : IQuery<PublicPage>;

internal sealed class GetPublicPageHandler(IAppDbContext db, ICacheService cache) : IQueryHandler<GetPublicPage, PublicPage>
{
    private static readonly TimeSpan Expiration = TimeSpan.FromHours(1);

    public async Task<Result<PublicPage>> HandleAsync(GetPublicPage query, CancellationToken cancellationToken)
    {
        // Before the cache, so that nobody can fill it with addresses that do not exist.
        if (!PageKeys.All.Contains(query.Key))
        {
            return SettingsErrors.PageNotFound;
        }

        var found = await cache.GetOrCreateAsync(
            $"{CacheTags.Content(query.Key)}:{(query.Language == Language.En ? "en" : "ar")}",
            token => ReadAsync(query, token),
            [CacheTags.Content(query.Key)],
            Expiration,
            cancellationToken);
        return found.Page is { } page ? page : SettingsErrors.PageNotFound;
    }

    private async Task<Entry> ReadAsync(GetPublicPage query, CancellationToken cancellationToken)
    {
        var page = await db.ContentPages.AsNoTracking().SingleAsync(page => page.Key == query.Key, cancellationToken);
        return new Entry(page.PublishedAt is not { } publishedAt ? null : new PublicPage(
            page.Key,
            page.Published.TitleIn(query.Language)!,
            page.Published.BodyHtmlIn(query.Language)!,
            page.Published.HeroImageUrl?.Value,
            page.Published.SeoTitleIn(query.Language),
            page.Published.SeoDescriptionIn(query.Language),
            publishedAt));
    }

    /// <summary>"Not published" is cached too, and a cache may not keep a bare null.</summary>
    private sealed record Entry(PublicPage? Page);
}
