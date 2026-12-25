using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reviews.Storefront;

/// <summary>"What our customers say": every approved comment, the newest first (013, FR-006).</summary>
/// <param name="Stars">Exactly this many. Null for all.</param>
public sealed record ListReviews(Language Language, int? Stars, int Page) : IQuery<PublicReviews>
{
    public const int PageSize = 12;
}

/// <param name="Rating">Of everything the shop sells, with and without a comment. The filter does not change it (FR-015).</param>
public sealed record PublicReviews(IReadOnlyList<PublicReview> Items, int Page, int PageSize, int Total, RatingFigures Rating);

internal sealed class ListReviewsValidator : AbstractValidator<ListReviews>
{
    public ListReviewsValidator()
    {
        RuleFor(query => query.Stars).InclusiveBetween(1, Review.MaxStars);
        RuleFor(query => query.Page).ValidPage();
    }
}

internal sealed class ListReviewsHandler(IAppDbContext db, ICacheService cache) : IQueryHandler<ListReviews, PublicReviews>
{
    public async Task<Result<PublicReviews>> HandleAsync(ListReviews query, CancellationToken cancellationToken)
    {
        var lang = query.Language == Language.En ? "en" : "ar";

        // The catalogue's tag because of the products' names, and because a hidden one takes its reviews with it.
        return await cache.GetOrCreateAsync(
            FormattableString.Invariant($"reviews:{lang}:{query.Stars ?? 0}:{query.Page}"),
            token => ReadAsync(query, token),
            [CacheTags.Reviews, CacheTags.Catalog],
            TimeSpan.FromMinutes(10),
            cancellationToken);
    }

    private async Task<PublicReviews> ReadAsync(ListReviews query, CancellationToken cancellationToken)
    {
        var reviews = db.Reviews.AsNoTracking().VisibleToShoppers(db);
        if (query.Stars is { } stars)
        {
            reviews = reviews.Where(review => review.Rating == stars);
        }

        var page = await reviews.OrderByDescending(review => review.SentAt).ThenByDescending(review => review.Id)
            .ToRows(db, query.Language)
            .ToPageAsync(query.Page, ListReviews.PageSize, cancellationToken);
        return new PublicReviews(
            [.. page.Items.Select(row => row.In(query.Language))], page.Page, page.PageSize, page.Total,
            await ReadOverallAsync(cancellationToken));
    }

    private async Task<RatingFigures> ReadOverallAsync(CancellationToken cancellationToken)
    {
        var products = db.Products.VisibleToShoppers(db.Categories);
        var sums = await db.ProductRatings.Where(rating => products.Any(product => product.Id == rating.ProductId))
            .GroupBy(_ => 1)
            .Select(all => new
            {
                One = all.Sum(rating => rating.Star1),
                Two = all.Sum(rating => rating.Star2),
                Three = all.Sum(rating => rating.Star3),
                Four = all.Sum(rating => rating.Star4),
                Five = all.Sum(rating => rating.Star5),
            })
            .SingleOrDefaultAsync(cancellationToken);
        var overall = sums is null ? new StarCounts(0, 0, 0, 0, 0) : new StarCounts(sums.One, sums.Two, sums.Three, sums.Four, sums.Five);
        return new RatingFigures(overall.Average, overall.Count);
    }
}
