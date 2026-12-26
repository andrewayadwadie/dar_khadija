using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Shopping;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reviews.Admin;

/// <summary>The inbox, the newest first, also about products that are hidden or deleted (013, US2).</summary>
/// <param name="Status">Null for all.</param>
/// <param name="Stars">Exactly this many. Null for all.</param>
/// <param name="ProductId">Null for all.</param>
/// <param name="CustomerId">Only what this customer wrote (015). Null for all.</param>
/// <param name="WithComment">False shows the stars without a comment too.</param>
public sealed record ListReviewsForAdmins(
    ReviewStatus? Status, int? Stars, int? ProductId, int? CustomerId, bool WithComment, int Page, int PageSize)
    : IQuery<PagedList<AdminReviewView>>;

internal sealed class ListReviewsForAdminsValidator : AbstractValidator<ListReviewsForAdmins>
{
    public ListReviewsForAdminsValidator()
    {
        RuleFor(query => query.Status).IsInEnum();
        RuleFor(query => query.Stars).InclusiveBetween(1, Review.MaxStars);
        RuleFor(query => query.ProductId).GreaterThan(0);
        RuleFor(query => query.CustomerId).GreaterThan(0);
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class ListReviewsForAdminsHandler(IAppDbContext db)
    : IQueryHandler<ListReviewsForAdmins, PagedList<AdminReviewView>>
{
    public async Task<Result<PagedList<AdminReviewView>>> HandleAsync(
        ListReviewsForAdmins query, CancellationToken cancellationToken)
    {
        var reviews = db.Reviews.AsNoTracking().ForInbox(query.WithComment);
        if (query.Status is { } status)
        {
            reviews = reviews.Where(review => review.Status == status);
        }

        if (query.Stars is { } stars)
        {
            reviews = reviews.Where(review => review.Rating == stars);
        }

        if (query.ProductId is { } productId)
        {
            reviews = reviews.Where(review => review.ProductId == productId);
        }

        if (query.CustomerId is { } customerId)
        {
            reviews = reviews.Of(ShopperId.Customer(customerId));
        }

        var page = await reviews.OrderByDescending(review => review.SentAt).ThenByDescending(review => review.Id).WithVerified(db)
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);
        return new PagedList<AdminReviewView>(
            await AdminReviewView.ShowAsync(db, page.Items, cancellationToken), page.Page, page.PageSize, page.Total);
    }
}

internal static class InboxSelection
{
    /// <summary>The list and its counts ask the same, so that the numbers fit what is shown.</summary>
    public static IQueryable<Review> ForInbox(this IQueryable<Review> reviews, bool withComment) =>
        withComment ? reviews.Where(review => review.Comment != null) : reviews;
}
