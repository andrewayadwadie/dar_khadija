using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Seo;

public sealed record GetSitemapProducts(int Page) : IQuery<IReadOnlyList<SitemapItem>>
{
    public const int PageSize = 10_000;
}

internal sealed class GetSitemapProductsValidator : AbstractValidator<GetSitemapProducts>
{
    public GetSitemapProductsValidator() =>
        RuleFor(query => query.Page).InclusiveBetween(1, 1 + (int.MaxValue / GetSitemapProducts.PageSize));
}

internal sealed class GetSitemapProductsHandler(IAppDbContext db, ICacheService cache)
    : IQueryHandler<GetSitemapProducts, IReadOnlyList<SitemapItem>>
{
    public async Task<Result<IReadOnlyList<SitemapItem>>> HandleAsync(GetSitemapProducts query, CancellationToken cancellationToken)
    {
        var items = await cache.GetOrCreateAsync(FormattableString.Invariant($"seo:products:{query.Page}"),
            token => db.Products.VisibleToShoppers(db.Categories).OrderBy(product => product.Id)
                .Skip((query.Page - 1) * GetSitemapProducts.PageSize).Take(GetSitemapProducts.PageSize)
                .Select(product => new SitemapItem(product.Slug.Value, product.UpdatedAt)).ToArrayAsync(token),
            [CacheTags.Catalog], cancellationToken);
        return items;
    }
}
