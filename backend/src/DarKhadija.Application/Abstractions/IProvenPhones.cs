using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// The number a guest confirmed with a code, for <see cref="OtpPolicy.ProvenPhoneLifetime"/> (016, FR-002). So waiting for a
/// second size needs no second code. A customer has the number of her account instead.
/// </summary>
public interface IProvenPhones
{
    Task<PhoneNumber?> FindAsync(ShopperId guest, CancellationToken cancellationToken);

    /// <summary>In the place of one she confirmed before.</summary>
    Task KeepAsync(ShopperId guest, PhoneNumber phone, CancellationToken cancellationToken);
}
