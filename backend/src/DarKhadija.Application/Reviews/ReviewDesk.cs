using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reviews;
using Microsoft.EntityFrameworkCore;
using ProductFilter = DarKhadija.Application.Storefront.Products.ProductFilter;

namespace DarKhadija.Application.Reviews;

/// <param name="Tags">Of what shoppers see change. Empty when they see no difference.</param>
/// <param name="Ratings">The new figures of every product that was held, in the order of the products' ids.</param>
internal sealed record ReviewChanges(IReadOnlyCollection<string> Tags, IReadOnlyList<ProductRating> Ratings);

/// <summary>
/// The only place that writes reviews (013, FR-002, SC-003). It holds the rating rows of the products, changes the
/// reviews and counts the stars again from the reviews themselves, never by adding or taking away one.
/// </summary>
internal sealed class ReviewDesk(IAppDbContext db, IRatingLocks locks)
{
    /// <summary>
    /// Runs inside the caller's transaction and takes the last lock of it. A refused change saves nothing, and the caller
    /// passes the refusal on, so that the transaction is rolled back.
    /// </summary>
    /// <param name="productIds">Every product that a review of it may change.</param>
    /// <param name="which">Picks the reviews to change out of all those of these products.</param>
    /// <param name="change">Gets those reviews as they are now that nobody else can change them. What it adds to the list is sent, what it takes out is deleted.</param>
    /// <param name="cancellationToken">Ends it before it is saved.</param>
    public async Task<Result<ReviewChanges>> ChangeAsync(
        IReadOnlyCollection<int> productIds,
        Func<IQueryable<Review>, IQueryable<Review>> which,
        Func<List<Review>, Task<Result>> change,
        CancellationToken cancellationToken)
    {
        var ratings = await locks.LockAsync(productIds, cancellationToken);
        var reviews = await which(db.Reviews.Where(review => productIds.Contains(review.ProductId))).ToListAsync(cancellationToken);
        List<Review> earlier = [.. reviews];
        var shownBefore = Shown.Of(earlier);

        var changed = await change(reviews);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        db.Reviews.RemoveRange(earlier.Except(reviews));
        db.Reviews.AddRange(reviews.Except(earlier));
        await db.SaveChangesAsync(cancellationToken); // The stars are counted in the database.

        var tags = new HashSet<string>();
        foreach (var rating in ratings)
        {
            tags.UnionWith(await CountAgainAsync(rating, cancellationToken));
        }

        if (!shownBefore.SetEquals(Shown.Of(reviews)))
        {
            tags.UnionWith([CacheTags.Reviews, CacheTags.Home]);
        }

        await db.SaveChangesAsync(cancellationToken);
        return new ReviewChanges(tags, ratings);
    }

    /// <summary>One product at a time, so that the index finds its stars and no other product's reviews are read.</summary>
    private async Task<IReadOnlyCollection<string>> CountAgainAsync(ProductRating rating, CancellationToken cancellationToken)
    {
        var productId = rating.ProductId;
        var counted = await db.Reviews.Where(review => review.ProductId == productId).WhichCount()
            .GroupBy(review => review.Rating)
            .Select(group => new { Stars = group.Key, Count = group.Count() })
            .ToDictionaryAsync(row => (int)row.Stars, row => row.Count, cancellationToken);

        var before = rating.Count;
        if (!rating.Replace(new StarCounts(Of(1), Of(2), Of(3), Of(4), Of(5))))
        {
            return [];
        }

        // Below this many the product shows no figures, so only the average over the whole shop is another one.
        return Math.Max(before, rating.Count) < ProductFilter.MinRatings
            ? [CacheTags.Reviews]
            : [CacheTags.Reviews, .. ProductTags.Of(productId)];

        int Of(int stars) => counted.GetValueOrDefault(stars);
    }

    /// <summary>What shoppers read of a published review. Another date also gives it another place in the list.</summary>
    private sealed record Shown(
        int Id, int Rating, string? Comment, string? DisplayName, int? GuestNumber, DateTime SentAt, DateTime? FeaturedAt)
    {
        public static HashSet<Shown> Of(IEnumerable<Review> reviews) =>
        [
            .. reviews.Where(review => review.IsPublished).Select(review => new Shown(
                review.Id, review.Rating, review.Comment, review.DisplayName, review.GuestNumber, review.SentAt, review.FeaturedAt)),
        ];
    }
}
