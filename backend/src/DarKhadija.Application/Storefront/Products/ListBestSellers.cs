using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

public sealed record ListBestSellers(Language Language, int Page, int PageSize) : IQuery<PagedList<ProductCardView>>;

internal sealed class ListBestSellersValidator : AbstractValidator<ListBestSellers>
{
    public ListBestSellersValidator()
    {
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).InclusiveBetween(1, 48);
    }
}

internal static class BestSellerQueries
{
    /// <summary>Visible products marked Best seller, in no order yet.</summary>
    public static IQueryable<Product> BestSellers(this IAppDbContext db) =>
        db.Products.AsNoTracking().VisibleToShoppers(db.Categories).Where(product => product.IsBestSeller);

    // Filter before taking the home section or a page so hidden products never use a place.
    public static IQueryable<int> BestSellerIds(this IAppDbContext db) =>
        db.BestSellers()
            .OrderBy(product => product.BestSellerOrder).ThenBy(product => product.Id)
            .Select(product => product.Id);
}

internal sealed class ListBestSellersHandler(IAppDbContext db, ICacheService cache, IClock clock)
    : IQueryHandler<ListBestSellers, PagedList<ProductCardView>>
{
    public async Task<Result<PagedList<ProductCardView>>> HandleAsync(ListBestSellers query, CancellationToken cancellationToken)
    {
        var lang = query.Language == Language.En ? "en" : "ar";
        return await cache.GetOrCreateAsync(
            FormattableString.Invariant($"best-sellers:{lang}:{query.Page}:{query.PageSize}"),
            token => ReadAsync(query, token),
            [CacheTags.BestSellers, CacheTags.Catalog, CacheTags.Settings],
            TimeSpan.FromMinutes(10),
            cancellationToken);
    }

    private async Task<PagedList<ProductCardView>> ReadAsync(ListBestSellers query, CancellationToken cancellationToken)
    {
        var page = await db.BestSellerIds().ToPageAsync(query.Page, query.PageSize, cancellationToken);
        var items = await ProductCard.ReadInOrderAsync(db, page.Items, query.Language, clock.UtcNow, cancellationToken);
        return new PagedList<ProductCardView>(items, page.Page, page.PageSize, page.Total);
    }
}
