using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using FluentValidation;

namespace DarKhadija.Application.Reviews.Storefront;

/// <summary>Takes back what she sent, also about a hidden product (013, FR-014). Without a review it is fine too.</summary>
public sealed record DeleteMyReview(int ProductId) : ICommand<Unit>, IPublicChange
{
    /// <inheritdoc cref="SendReview.ChangedTags"/>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

internal sealed class DeleteMyReviewValidator : AbstractValidator<DeleteMyReview>
{
    public DeleteMyReviewValidator() => RuleFor(command => command.ProductId).GreaterThan(0);
}

internal sealed class DeleteMyReviewHandler(IShopper shopper, ICustomerLocks customers, ReviewDesk desk)
    : ICommandHandler<DeleteMyReview, Unit>
{
    public async Task<Result<Unit>> HandleAsync(DeleteMyReview command, CancellationToken cancellationToken)
    {
        if (shopper.Current is not { } her)
        {
            return new Unit();
        }

        if (her.CustomerId is { } id && await customers.LockAsync(id, cancellationToken) is not { MaySignIn: true })
        {
            return CustomerErrors.SessionEnded;
        }

        var deleted = await desk.ChangeAsync(
            [command.ProductId],
            reviews => reviews.Of(her),
            hers =>
            {
                hers.Clear();
                return Task.FromResult(Result.Success());
            },
            cancellationToken);
        if (deleted.IsFailure)
        {
            return deleted.Error;
        }

        command.ChangedTags = deleted.Value.Tags;
        shopper.Keep(her);
        return new Unit();
    }
}
