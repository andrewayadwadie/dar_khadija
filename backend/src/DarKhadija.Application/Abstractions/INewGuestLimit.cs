using DarKhadija.Domain.Shopping;

namespace DarKhadija.Application.Abstractions;

/// <summary>How many new guests one address may start (009, FR-012).</summary>
public interface INewGuestLimit
{
    /// <summary>
    /// Counts one attempt when nothing is stored for <paramref name="shopper"/>, so an invented id counts like no
    /// id. Returns how long the caller must wait when over the limit.
    /// </summary>
    Task<TimeSpan?> AttemptAsync(string address, ShopperId? shopper, CancellationToken cancellationToken);
}
