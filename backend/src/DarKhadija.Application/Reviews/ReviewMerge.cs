using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reviews;

/// <summary>Moves a guest's reviews into her account when she signs in or registers (013, FR-012).</summary>
internal sealed class ReviewMerge(IAppDbContext db, ReviewDesk desk)
{
    /// <summary>
    /// The last step of the caller's transaction, which holds the customer's row: the ratings are locked after everything
    /// else. A review keeps its decision and its signature. Of two reviews of one product the one she sent later stays.
    /// </summary>
    /// <returns>The tags of what shoppers see change.</returns>
    public async Task<IReadOnlyCollection<string>> ApplyAsync(ShopperId guest, int customerId, CancellationToken cancellationToken)
    {
        var products = await db.Reviews.Of(guest).Select(review => review.ProductId).ToListAsync(cancellationToken);
        if (products.Count == 0)
        {
            return [];
        }

        var key = GuestKey.Of(guest);
        var moved = await desk.ChangeAsync(
            products,
            reviews => reviews.Where(review => review.GuestKey == key || review.CustomerId == customerId),
            reviews =>
            {
                foreach (var ofProduct in reviews.GroupBy(review => review.ProductId).ToList())
                {
                    // What leaves the list is deleted before the other one moves, or the account would have two for a moment.
                    var latest = ofProduct.OrderByDescending(review => review.SentAt).ThenBy(review => review.Id).First();
                    reviews.RemoveAll(review => review.ProductId == ofProduct.Key && review != latest);
                    if (latest.CustomerId is null)
                    {
                        latest.JoinAccount(customerId);
                    }
                }

                return Task.FromResult(Result.Success());
            },
            cancellationToken);
        return moved.Value.Tags;
    }
}
