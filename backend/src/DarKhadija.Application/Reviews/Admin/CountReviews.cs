using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reviews;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reviews.Admin;

/// <summary>For the tabs of the inbox and the number in the menu, which the dashboard asks for all the time (013, FR-017).</summary>
/// <param name="WithComment">As in <see cref="ListReviewsForAdmins"/>.</param>
public sealed record CountReviews(bool WithComment) : IQuery<ReviewCounts>;

/// <param name="Pending">The same with and without the filter: only a comment waits.</param>
public sealed record ReviewCounts(int Pending, int Approved, int Declined);

internal sealed class CountReviewsHandler(IAppDbContext db) : IQueryHandler<CountReviews, ReviewCounts>
{
    public async Task<Result<ReviewCounts>> HandleAsync(CountReviews query, CancellationToken cancellationToken)
    {
        var counted = await db.Reviews.ForInbox(query.WithComment).GroupBy(review => review.Status)
            .Select(group => new { Status = group.Key, Count = group.Count() })
            .ToDictionaryAsync(group => group.Status, group => group.Count, cancellationToken);
        return new ReviewCounts(Of(ReviewStatus.Pending), Of(ReviewStatus.Approved), Of(ReviewStatus.Declined));

        int Of(ReviewStatus status) => counted.GetValueOrDefault(status);
    }
}
