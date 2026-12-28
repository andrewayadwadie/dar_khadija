using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Seo;

public sealed record SitemapItem(string Slug, DateTime UpdatedAt);
public sealed record SitemapPage(string Key, DateTime UpdatedAt);
public sealed record Sitemap(IReadOnlyList<SitemapItem> Categories, IReadOnlyList<SitemapPage> Pages, int ProductPages);
public sealed record GetSitemap : IQuery<Sitemap>;

internal sealed class GetSitemapHandler(IAppDbContext db, ICacheService cache) : IQueryHandler<GetSitemap, Sitemap>
{
    public async Task<Result<Sitemap>> HandleAsync(GetSitemap query, CancellationToken cancellationToken) =>
        await cache.GetOrCreateAsync("seo:sitemap", ReadAsync,
            [CacheTags.Catalog, .. PageKeys.All.Select(CacheTags.Content)], cancellationToken);

    private async Task<Sitemap> ReadAsync(CancellationToken token)
    {
        var categories = await db.Categories.VisibleToShoppers().OrderBy(category => category.Id)
            .Select(category => new SitemapItem(category.Slug.Value, category.UpdatedAt)).ToListAsync(token);
        var pages = await db.ContentPages.Where(page => page.PublishedAt != null).OrderBy(page => page.Key)
            .Select(page => new SitemapPage(page.Key, page.PublishedAt!.Value)).ToListAsync(token);
        var count = await db.Products.VisibleToShoppers(db.Categories).CountAsync(token);
        return new Sitemap(categories, pages, (int)Math.Ceiling((double)count / GetSitemapProducts.PageSize));
    }
}
