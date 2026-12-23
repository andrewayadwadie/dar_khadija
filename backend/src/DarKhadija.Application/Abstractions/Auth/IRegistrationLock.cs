using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>Checks and reserves a phone, for a new account or a changed number, until the transaction ends.</summary>
public interface IRegistrationLock
{
    Task<bool> IsTakenAsync(PhoneNumber phone, CancellationToken cancellationToken);
}
