using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reviews;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reviews.Admin;

/// <summary>
/// One review as it is now (013, US2). The list cannot always tell: a review that was decided or changed may no longer
/// fit its filters.
/// </summary>
public sealed record GetReviewForAdmins(int Id) : IQuery<AdminReviewView>;

internal sealed class GetReviewForAdminsHandler(IAppDbContext db) : IQueryHandler<GetReviewForAdmins, AdminReviewView>
{
    public async Task<Result<AdminReviewView>> HandleAsync(GetReviewForAdmins query, CancellationToken cancellationToken) =>
        await db.ReadOneAsync(query.Id, cancellationToken) is { } found ? found : ReviewErrors.NotFound;
}

/// <param name="View">The review after the change.</param>
/// <param name="Tags">As in <see cref="ReviewChanges"/>.</param>
internal sealed record ChangedReview(AdminReviewView View, IReadOnlyCollection<string> Tags);

/// <summary>How the staff change one review: they send the version they read, and get the review as it is now.</summary>
internal static class OneReview
{
    /// <summary>Null once she deleted it.</summary>
    public static async Task<AdminReviewView?> ReadOneAsync(this IAppDbContext db, int id, CancellationToken cancellationToken)
    {
        var found = await db.Reviews.AsNoTracking().Where(review => review.Id == id).WithVerified(db).ToListAsync(cancellationToken);
        return (await AdminReviewView.ShowAsync(db, found, cancellationToken)).SingleOrDefault();
    }

    public static async Task<Result<ChangedReview>> ChangeOneAsync(
        this ReviewDesk desk, IAppDbContext db, int id, string version, Func<Review, Result> change, CancellationToken cancellationToken)
    {
        // A review never moves to another product, so this needs no lock.
        if (await db.Reviews.Where(review => review.Id == id).Select(review => (int?)review.ProductId)
            .SingleOrDefaultAsync(cancellationToken) is not { } productId)
        {
            return ReviewErrors.NotFound;
        }

        var changed = await desk.ChangeAsync(
            [productId], reviews => reviews.Where(review => review.Id == id), found => Task.FromResult(Change(found)), cancellationToken);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        return new ChangedReview((await db.ReadOneAsync(id, cancellationToken))!, changed.Value.Tags);

        Result Change(List<Review> found)
        {
            if (found.Count == 0)
            {
                return ReviewErrors.NotFound; // She deleted it while this change waited for its turn.
            }

            return found[0].HasVersion(Convert.FromHexString(version)) ? change(found[0]) : ReviewErrors.OldVersion;
        }
    }
}
