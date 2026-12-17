using DarKhadija.Domain.Settings;

namespace DarKhadija.Application.Abstractions;

/// <summary>
/// Reads the settings row and holds it until the transaction ends. Everything that changes the settings, the
/// phone numbers or the social links takes it first, so rules such as "one primary number" see every change.
/// </summary>
public interface ISettingsLock
{
    Task<SiteSettings> LockAsync(CancellationToken cancellationToken);
}
