using DarKhadija.Domain.Shopping;

namespace DarKhadija.Application.Abstractions;

/// <summary>How many reviews a guest, a customer and an address may send (013, FR-009).</summary>
public interface IReviewLimits
{
    /// <summary>
    /// Counts a review before it is saved, so many at once are no way around the limit. Over it nothing is counted, and
    /// the answer is how long she must wait.
    /// </summary>
    Task<TimeSpan?> CountAsync(ShopperId shopper, string address, CancellationToken cancellationToken);
}
