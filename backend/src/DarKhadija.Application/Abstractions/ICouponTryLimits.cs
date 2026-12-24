using DarKhadija.Domain.Shopping;

namespace DarKhadija.Application.Abstractions;

/// <summary>How many codes that are not valid a shopper and an address may try (012, FR-016).</summary>
public interface ICouponTryLimits
{
    /// <summary>
    /// Counts a try before its code is looked up, so many at once are no way around the limit. Over it nothing is
    /// counted, and the answer is how long she must wait.
    /// </summary>
    Task<TimeSpan?> CountAsync(ShopperId shopper, string address, CancellationToken cancellationToken);

    /// <summary>After a try whose code exists: it does not count.</summary>
    Task GiveBackAsync(ShopperId shopper, string address, CancellationToken cancellationToken);
}
