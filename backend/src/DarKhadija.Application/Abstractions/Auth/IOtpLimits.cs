using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>How often a code may be sent, for all purposes together. The numbers are in OtpPolicy.</summary>
public interface IOtpLimits
{
    /// <summary>Counts one send, or refuses it and counts nothing.</summary>
    /// <param name="address">The internet address that asks.</param>
    /// <param name="forCustomer">The phone has an account, or a signed-in customer asks. She may use the reserved part.</param>
    Task<Result<Unit>> CountSendAsync(
        PhoneNumber phone, string address, bool forCustomer, CancellationToken cancellationToken);

    /// <summary>After a message that could not be sent. The address and the shop keep their count.</summary>
    Task GiveBackAsync(PhoneNumber phone, CancellationToken cancellationToken);
}
