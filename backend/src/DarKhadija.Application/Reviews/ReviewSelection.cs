using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Shopping;

namespace DarKhadija.Application.Reviews;

/// <summary>A review, and whether she bought the product and kept it.</summary>
internal sealed class CheckedReview
{
    public required Review Review { get; init; }

    public required bool IsVerified { get; init; }
}

/// <summary>What a <see cref="Review"/> answers about itself, as queries (013). A test compares the two.</summary>
internal static class ReviewSelection
{
    /// <summary>The rule of <see cref="Review.Counts"/>.</summary>
    public static IQueryable<Review> WhichCount(this IQueryable<Review> reviews) =>
        reviews.Where(review => review.Status != ReviewStatus.Declined);

    /// <summary>The rule of <see cref="Review.IsPublished"/>. Whether shoppers see the product is another question.</summary>
    public static IQueryable<Review> WhichArePublished(this IQueryable<Review> reviews) =>
        reviews.Where(review => review.Status == ReviewStatus.Approved && review.Comment != null);

    /// <summary>What this customer or guest sent.</summary>
    public static IQueryable<Review> Of(this IQueryable<Review> reviews, ShopperId shopper)
    {
        if (shopper.CustomerId is { } id)
        {
            return reviews.Where(review => review.CustomerId == id);
        }

        var key = GuestKey.Of(shopper);
        return reviews.Where(review => review.GuestKey == key);
    }

    /// <summary>
    /// Verified is worked out from her orders and never stored, so it follows a later delivery or return (FR-010). The
    /// date of the delivery does not tell: an order that came back as a whole keeps it.
    /// </summary>
    public static IQueryable<CheckedReview> WithVerified(this IQueryable<Review> reviews, IAppDbContext db) =>
        reviews.Select(review => new CheckedReview
        {
            Review = review,
            IsVerified = db.Orders.Any(order => order.CustomerId == review.CustomerId && order.Status == OrderStatus.Delivered
                && order.Items.Any(item => item.ProductId == review.ProductId && item.ReturnedAt == null)),
        });
}
