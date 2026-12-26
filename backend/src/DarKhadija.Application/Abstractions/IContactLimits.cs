using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions;

/// <summary>How many messages a visitor, a phone number and an address may send from the contact page (014, FR-005).</summary>
public interface IContactLimits
{
    /// <summary>
    /// Counts a message before it is saved, so many at once are no way around the limit. Over any of the three nothing is
    /// counted, and the answer is how long she must wait.
    /// </summary>
    /// <param name="shopper">Without cookies a new guest each time, and then only the other two limits hold.</param>
    Task<TimeSpan?> CountAsync(ShopperId shopper, PhoneNumber phone, string address, CancellationToken cancellationToken);
}
