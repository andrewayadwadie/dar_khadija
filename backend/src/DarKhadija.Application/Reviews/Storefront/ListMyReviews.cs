using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reviews.Storefront;

/// <summary>What she sent, also about products that left the shop, the newest first (013, FR-016).</summary>
public sealed record ListMyReviews(Language Language, int Page) : IQuery<PagedList<MyReviewListItem>>
{
    public const int PageSize = 10;
}

public sealed record MyReviewListItem(MyReviewedProduct Product, MyReviewView Review);

/// <param name="ImageUrl">Its first picture.</param>
/// <param name="Slug">Null when shoppers no longer see the product. She can still delete her review.</param>
public sealed record MyReviewedProduct(int Id, string Name, string? ImageUrl, string? Slug);

internal sealed class ListMyReviewsValidator : AbstractValidator<ListMyReviews>
{
    public ListMyReviewsValidator() => RuleFor(query => query.Page).ValidPage();
}

internal sealed class ListMyReviewsHandler(IAppDbContext db, ICurrentCustomer caller)
    : IQueryHandler<ListMyReviews, PagedList<MyReviewListItem>>
{
    public async Task<Result<PagedList<MyReviewListItem>>> HandleAsync(ListMyReviews query, CancellationToken cancellationToken)
    {
        if (caller.Id is not { } id)
        {
            return CustomerErrors.SessionEnded;
        }

        var page = await db.Reviews.AsNoTracking().Where(review => review.CustomerId == id)
            .OrderByDescending(review => review.SentAt).ThenByDescending(review => review.Id).WithVerified(db)
            .ToPageAsync(query.Page, ListMyReviews.PageSize, cancellationToken);
        var products = await ReadProductsAsync(
            [.. page.Items.Select(found => found.Review.ProductId)], query.Language, cancellationToken);
        return new PagedList<MyReviewListItem>(
            [
                .. page.Items.Select(found =>
                    new MyReviewListItem(products[found.Review.ProductId], MyReviewView.Of(found, query.Language))),
            ],
            page.Page, page.PageSize, page.Total);
    }

    private async Task<Dictionary<int, MyReviewedProduct>> ReadProductsAsync(
        int[] ids, Language language, CancellationToken cancellationToken)
    {
        var english = language == Language.En;

        // Two queries, because the first one reads deleted products too, and that holds for everything in it.
        var visible = await db.Products.VisibleToShoppers(db.Categories).Where(product => ids.Contains(product.Id))
            .Select(product => product.Id).ToListAsync(cancellationToken);
        var products = await db.Products.IgnoreQueryFilters().AsNoTracking().Where(product => ids.Contains(product.Id))
            .Select(product => new
            {
                product.Id,
                product.Slug,
                Name = english ? product.NameEn : product.NameAr,
                ImageUrl = db.ProductImages.Where(image => image.ProductId == product.Id)
                    .OrderBy(image => image.DisplayOrder).ThenBy(image => image.Id).Select(image => image.Url).FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);
        return products.ToDictionary(product => product.Id, product => new MyReviewedProduct(
            product.Id, product.Name ?? "", product.ImageUrl, visible.Contains(product.Id) ? product.Slug.Value : null));
    }
}
