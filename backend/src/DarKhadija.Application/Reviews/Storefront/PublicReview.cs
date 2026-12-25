using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Reviews.Storefront;

/// <summary>An approved comment as everybody reads it, on /reviews and on the home page (013, FR-006).</summary>
/// <param name="Comment">As she wrote it, in either language of the site. Plain text with line breaks.</param>
/// <param name="Name">How it is signed, see <see cref="ReviewName"/>.</param>
/// <param name="IsVerified">She has a delivered order with this product and kept it.</param>
/// <param name="SentAt">When she last sent it.</param>
public sealed record PublicReview(
    int Id, int Rating, string Comment, string Name, bool IsVerified, DateTime SentAt, PublicReviewProduct Product);

public sealed record PublicReviewProduct(string Slug, string Name);

/// <summary>What the database has of a <see cref="PublicReview"/>. A guest's number becomes words afterwards.</summary>
internal sealed class PublicReviewRow
{
    public required Review Review { get; init; }

    public required bool IsVerified { get; init; }

    public required Slug Slug { get; init; }

    public required string? ProductName { get; init; }

    public PublicReview In(Language language) => new(
        Review.Id, Review.Rating, Review.Comment ?? "", ReviewName.In(language, Review.DisplayName, Review.GuestNumber) ?? "",
        IsVerified, Review.SentAt, new PublicReviewProduct(Slug.Value, ProductName ?? ""));
}

internal static class PublicReviewRows
{
    /// <summary>In the order that the reviews have.</summary>
    public static IQueryable<PublicReviewRow> ToRows(this IQueryable<Review> reviews, IAppDbContext db, Language language)
    {
        var english = language == Language.En;
        return from found in reviews.WithVerified(db)
               join product in db.Products on found.Review.ProductId equals product.Id
               select new PublicReviewRow
               {
                   Review = found.Review,
                   IsVerified = found.IsVerified,
                   Slug = product.Slug,
                   ProductName = english ? product.NameEn : product.NameAr,
               };
    }
}
