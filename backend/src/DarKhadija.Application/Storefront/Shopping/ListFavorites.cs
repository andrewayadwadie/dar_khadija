using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Shopping;

public sealed record ListFavorites(Language Language, int Page, int PageSize) : IQuery<PagedList<ProductCardView>>;

internal sealed class ListFavoritesValidator : AbstractValidator<ListFavorites>
{
    public ListFavoritesValidator()
    {
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).InclusiveBetween(1, 48);
    }
}

internal sealed class ListFavoritesHandler(IAppDbContext db, IFavoritesStore favorites, IShopper shopper, IClock clock)
    : IQueryHandler<ListFavorites, PagedList<ProductCardView>>
{
    public async Task<Result<PagedList<ProductCardView>>> HandleAsync(ListFavorites query, CancellationToken cancellationToken)
    {
        var saved = shopper.Current is { } guest ? await favorites.ReadAsync(guest, cancellationToken) : [];
        if (saved.Count == 0)
        {
            return new PagedList<ProductCardView>([], query.Page, query.PageSize, 0);
        }

        var visible = await db.Products.VisibleToShoppers(db.Categories)
            .Where(product => saved.Contains(product.Id))
            .Select(product => product.Id)
            .ToHashSetAsync(cancellationToken);
        var ids = saved.Where(visible.Contains).Skip((query.Page - 1) * query.PageSize).Take(query.PageSize).ToArray();
        var cards = await ProductCard.ReadInOrderAsync(db, ids, query.Language, clock.UtcNow, cancellationToken);
        return new PagedList<ProductCardView>(cards, query.Page, query.PageSize, visible.Count);
    }
}
