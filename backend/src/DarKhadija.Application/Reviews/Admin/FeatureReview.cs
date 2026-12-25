using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using FluentValidation;

namespace DarKhadija.Application.Reviews.Admin;

/// <summary>The body of PUT /reviews/{id}/featured.</summary>
public sealed record FeatureReviewBody(bool IsFeatured, string Version)
{
    public FeatureReview ToCommand(int id) => new(id, IsFeatured, Version);
}

/// <summary>Puts an approved comment first on the home page, or takes it back from there (013, FR-005, FR-006).</summary>
public sealed record FeatureReview(int Id, bool IsFeatured, string Version) : ICommand<AdminReviewView>, IPublicChange
{
    /// <inheritdoc cref="SetReviewStatus.ChangedTags"/>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

internal sealed class FeatureReviewValidator : AbstractValidator<FeatureReview>
{
    public FeatureReviewValidator() => RuleFor(command => command.Version).RowVersion();
}

internal sealed class FeatureReviewHandler(IAppDbContext db, ReviewDesk desk, IClock clock)
    : ICommandHandler<FeatureReview, AdminReviewView>
{
    public async Task<Result<AdminReviewView>> HandleAsync(FeatureReview command, CancellationToken cancellationToken)
    {
        var changed = await desk.ChangeOneAsync(
            db, command.Id, command.Version, review => review.Feature(command.IsFeatured, clock.UtcNow), cancellationToken);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        command.ChangedTags = changed.Value.Tags;
        return changed.Value.View;
    }
}
