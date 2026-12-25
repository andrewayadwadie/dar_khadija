using System.Text.Json.Serialization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reviews.Storefront;

/// <summary>What the shopper sent about a product, also about one that is hidden now (013, FR-008).</summary>
public sealed record GetMyReview(int ProductId, Language Language) : IQuery<MyReviewState>;

/// <param name="Review">Null before she sent one.</param>
/// <param name="Name">How a review she sends now would be signed. Null for a guest who has no number yet.</param>
public sealed record MyReviewState(MyReviewView? Review, string? Name);

/// <summary>What became of her review, in her words. She is never told who decided, or why.</summary>
public enum MyReviewStatus
{
    /// <summary>Its stars count, and its comment waits for an admin.</summary>
    [JsonStringEnumMemberName("PENDING")]
    Pending,

    [JsonStringEnumMemberName("PUBLISHED")]
    Published,

    /// <summary>Neither its comment nor its stars.</summary>
    [JsonStringEnumMemberName("NOT_PUBLISHED")]
    NotPublished,

    /// <summary>Stars without a comment.</summary>
    [JsonStringEnumMemberName("COUNTED")]
    Counted,
}

/// <param name="Name">How it is signed. A review she sent as a guest keeps its number in her account until she changes it.</param>
/// <param name="IsVerified">She has a delivered order with this product and kept it.</param>
public sealed record MyReviewView(int Rating, string? Comment, MyReviewStatus Status, string Name, DateTime SentAt, bool IsVerified)
{
    internal static MyReviewView Of(CheckedReview found, Language language)
    {
        var review = found.Review;
        var status = review switch
        {
            { Counts: false } => MyReviewStatus.NotPublished,
            { Comment: null } => MyReviewStatus.Counted,
            { IsPublished: true } => MyReviewStatus.Published,
            _ => MyReviewStatus.Pending,
        };

        // Only what a deleted account left has no name, and that is nobody's own review.
        var name = ReviewName.In(language, review.DisplayName, review.GuestNumber) ?? "";
        return new MyReviewView(review.Rating, review.Comment, status, name, review.SentAt, found.IsVerified);
    }
}

internal sealed class GetMyReviewValidator : AbstractValidator<GetMyReview>
{
    public GetMyReviewValidator() => RuleFor(query => query.ProductId).GreaterThan(0);
}

internal sealed class GetMyReviewHandler(IAppDbContext db, IShopper shopper) : IQueryHandler<GetMyReview, MyReviewState>
{
    public async Task<Result<MyReviewState>> HandleAsync(GetMyReview query, CancellationToken cancellationToken)
    {
        if (shopper.Current is not { } her)
        {
            return new MyReviewState(null, null);
        }

        var hers = db.Reviews.AsNoTracking().Of(her);
        var found = await hers.Where(review => review.ProductId == query.ProductId).WithVerified(db)
            .SingleOrDefaultAsync(cancellationToken);
        var name = her.CustomerId is { } id
            ? ReviewName.Of(await db.Customers.Where(customer => customer.Id == id).Select(customer => customer.FullName)
                .SingleOrDefaultAsync(cancellationToken) ?? "")
            : ReviewName.In(query.Language, null, await hers.MinAsync(review => review.GuestNumber, cancellationToken));
        return new MyReviewState(found is null ? null : MyReviewView.Of(found, query.Language), name);
    }
}
