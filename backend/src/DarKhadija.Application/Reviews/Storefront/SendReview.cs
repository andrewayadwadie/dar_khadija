using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reviews.Storefront;

/// <summary>The body of PUT /products/{id}/my-review.</summary>
/// <param name="Rating">1 to 5 stars.</param>
/// <param name="Comment">At most 1,000 characters of plain text without links. Without one the stars count alone.</param>
public sealed record SendReviewBody(int Rating, string? Comment = null)
{
    public SendReview ToCommand(int productId, Language language) => new(productId, Rating, Comment, language);
}

/// <summary>
/// Rates a product, or changes what she sent before (013, FR-001, FR-008). Without a transaction around it, because a
/// repeated one would count a try twice.
/// </summary>
public sealed record SendReview(int ProductId, int Rating, string? Comment, Language Language)
    : ICommand<SentReview>, IWithoutTransaction, IPublicChange
{
    /// <summary>Set by the handler: only the desk knows whether shoppers see a difference.</summary>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

/// <param name="Rating">The product's figures with her stars in them.</param>
public sealed record SentReview(MyReviewView Review, RatingFigures Rating);

/// <summary>The site shows them from 3 ratings on.</summary>
/// <param name="Average">With two places. 0 while there are no ratings.</param>
public sealed record RatingFigures(decimal Average, int Count);

internal sealed class SendReviewValidator : AbstractValidator<SendReview>
{
    public SendReviewValidator()
    {
        RuleFor(command => command.ProductId).GreaterThan(0);
        RuleFor(command => command.Rating).InclusiveBetween(1, Review.MaxStars);
    }
}

internal sealed class SendReviewHandler(
    IAppDbContext db, IShopper shopper, ICurrentCustomer caller, IReviewLimits limits, ICustomerLocks customers, ReviewDesk desk,
    IGuestNumbers numbers, IClock clock)
    : ICommandHandler<SendReview, SentReview>
{
    public async Task<Result<SentReview>> HandleAsync(SendReview command, CancellationToken cancellationToken)
    {
        // First, so that a text she has to correct costs no try.
        var comment = ReviewComment.Create(command.Comment);
        if (comment.IsFailure)
        {
            return comment.Error;
        }

        var her = shopper.Current ?? ShopperId.NewGuest();
        if (await limits.CountAsync(her, caller.Ip ?? "unknown", cancellationToken) is { } wait)
        {
            return ReviewErrors.TooManySent(wait);
        }

        var saved = await db.ExecuteInTransactionAsync(token => SaveAsync(command, her, comment.Value, token), cancellationToken);
        if (saved.IsSuccess)
        {
            shopper.Keep(her);
        }

        return saved;
    }

    private async Task<Result<SentReview>> SaveAsync(
        SendReview command, ShopperId her, ReviewComment? comment, CancellationToken cancellationToken)
    {
        Customer? customer = null;
        if (her.CustomerId is { } id)
        {
            customer = await customers.LockAsync(id, cancellationToken);
            if (customer is not { MaySignIn: true })
            {
                return CustomerErrors.SessionEnded;
            }
        }

        List<Review> sent = [];
        var changed = await desk.ChangeAsync([command.ProductId], reviews => reviews.Of(her), SendAsync, cancellationToken);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        command.ChangedTags = changed.Value.Tags;
        var (review, rating) = (sent[0], changed.Value.Ratings[0]);
        var isVerified = customer is not null && await db.Reviews.Where(row => row.Id == review.Id).WithVerified(db)
            .Select(row => row.IsVerified).SingleAsync(cancellationToken);
        return new SentReview(
            MyReviewView.Of(new CheckedReview { Review = review, IsVerified = isVerified }, command.Language),
            new RatingFigures(rating.Average, rating.Count));

        async Task<Result> SendAsync(List<Review> hers)
        {
            if (!await db.Products.VisibleToShoppers(db.Categories)
                .AnyAsync(product => product.Id == command.ProductId, cancellationToken))
            {
                return CatalogErrors.ProductNotFound;
            }

            var author = customer is null
                ? ReviewAuthor.Guest(GuestKey.Of(her), await NumberAsync(her, cancellationToken))
                : ReviewAuthor.Customer(customer.Id, customer.FullName!); // Only a deleted account has none.
            if (hers.Count == 0)
            {
                hers.Add(Review.Send(command.ProductId, author, command.Rating, comment, clock.UtcNow));
            }
            else
            {
                hers[0].SendAgain(author, command.Rating, comment, clock.UtcNow);
            }

            sent = hers;
            return Result.Success();
        }
    }

    /// <summary>The number of any review she has, so all of them are signed alike.</summary>
    private async Task<int> NumberAsync(ShopperId guest, CancellationToken cancellationToken) =>
        await db.Reviews.Of(guest).MinAsync(review => review.GuestNumber, cancellationToken)
        ?? await numbers.NextAsync(cancellationToken);
}
