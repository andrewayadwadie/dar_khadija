using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reviews;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reviews.Admin;

/// <summary>
/// Approves, declines or sends back one review or many (013, FR-005). A decision is about the text that the admin read:
/// a review that changed since is left as it is, and the others change.
/// </summary>
/// <param name="Reviews">1 to 100, each once.</param>
public sealed record SetReviewStatus(IReadOnlyList<ReadReview> Reviews, ReviewStatus Status)
    : ICommand<ReviewStatusResult>, IPublicChange
{
    /// <summary>Set by the handler: only the desk knows whether shoppers see a difference.</summary>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

/// <param name="Version">As the list gave it.</param>
public sealed record ReadReview(int Id, string Version);

/// <param name="Updated">The ids of those that have the status now.</param>
public sealed record ReviewStatusResult(IReadOnlyList<int> Updated, IReadOnlyList<SkippedReview> Skipped);

/// <summary>Why one was left as it is.</summary>
/// <param name="Code">REVIEW_CHANGED, REVIEW_NOT_FOUND or REVIEW_HAS_NO_COMMENT.</param>
public sealed record SkippedReview(int Id, string Code);

internal sealed class SetReviewStatusValidator : AbstractValidator<SetReviewStatus>
{
    public const int MaxReviews = 100;

    public SetReviewStatusValidator()
    {
        RuleFor(command => command.Status).IsInEnum();
        RuleFor(command => command.Reviews).Cascade(CascadeMode.Stop)
            .NotEmpty()
            .Must(reviews => reviews.Count <= MaxReviews).WithMessage($"Pick at most {MaxReviews}.")
            .Must(reviews => reviews.DistinctBy(review => review?.Id).Count() == reviews.Count).WithMessage("Pick each review once.");
        RuleForEach(command => command.Reviews).NotNull().ChildRules(review =>
        {
            review.RuleFor(read => read.Id).GreaterThan(0);
            review.RuleFor(read => read.Version).RowVersion();
        });
    }
}

internal sealed class SetReviewStatusHandler(IAppDbContext db, ICurrentAdmin admin, ReviewDesk desk, IClock clock)
    : ICommandHandler<SetReviewStatus, ReviewStatusResult>
{
    public async Task<Result<ReviewStatusResult>> HandleAsync(SetReviewStatus command, CancellationToken cancellationToken)
    {
        var adminId = admin.Id ?? throw new InvalidOperationException("Only a signed-in admin decides about a review.");
        int[] ids = [.. command.Reviews.Select(read => read.Id)];

        // A review never moves to another product, so this needs no lock.
        var products = await db.Reviews.Where(review => ids.Contains(review.Id)).Select(review => review.ProductId).Distinct()
            .ToListAsync(cancellationToken);
        if (products.Count == 0)
        {
            return new ReviewStatusResult([], [.. ids.Select(id => new SkippedReview(id, ReviewErrors.NotFound.Code))]);
        }

        List<int> updated = [];
        List<SkippedReview> skipped = [];
        var changed = await desk.ChangeAsync(
            products,
            reviews => reviews.Where(review => ids.Contains(review.Id)),
            found =>
            {
                var held = found.ToDictionary(review => review.Id);
                foreach (var read in command.Reviews)
                {
                    var decided = Decide(held.GetValueOrDefault(read.Id), read.Version);
                    if (decided.IsSuccess)
                    {
                        updated.Add(read.Id);
                    }
                    else
                    {
                        skipped.Add(new SkippedReview(read.Id, decided.Error.Code));
                    }
                }

                return Task.FromResult(Result.Success());
            },
            cancellationToken);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        command.ChangedTags = changed.Value.Tags;
        return new ReviewStatusResult(updated, skipped);

        Result Decide(Review? review, string version)
        {
            if (review is null)
            {
                return ReviewErrors.NotFound;
            }

            return review.HasVersion(Convert.FromHexString(version))
                ? review.Decide(command.Status, adminId, clock.UtcNow)
                : ReviewErrors.Changed;
        }
    }
}
