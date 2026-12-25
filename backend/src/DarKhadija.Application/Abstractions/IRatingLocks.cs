using DarKhadija.Domain.Reviews;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Reads the ratings of products and holds their rows until the transaction ends, so everyone who writes a review of one
/// product takes turns and the stars are counted right (013, SC-003). Locks are always taken in the order customer, order,
/// variants, coupon, product rating: this one is the last.
/// </summary>
public interface IRatingLocks
{
    /// <summary>In the order of the products' ids. A product that does not exist is missing from the answer.</summary>
    Task<IReadOnlyList<ProductRating>> LockAsync(IReadOnlyCollection<int> productIds, CancellationToken cancellationToken);
}
