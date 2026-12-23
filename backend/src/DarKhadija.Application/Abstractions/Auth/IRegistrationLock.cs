using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>Checks and reserves a phone until the registration transaction ends.</summary>
public interface IRegistrationLock
{
    Task<bool> IsTakenAsync(PhoneNumber phone, CancellationToken cancellationToken);
}
