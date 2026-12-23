using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>
/// Messages to a customer's phone. A success means that the provider took the message, not that it arrived.
/// </summary>
public interface IOtpSender
{
    Task<Result<Unit>> SendCodeAsync(PhoneNumber phone, string code, Language language, CancellationToken cancellationToken);

    /// <summary>Tells the old number that the account now uses another one, and how to reach the shop.</summary>
    Task<Result<Unit>> SendPhoneChangedAsync(PhoneNumber oldPhone, Language language, CancellationToken cancellationToken);
}
