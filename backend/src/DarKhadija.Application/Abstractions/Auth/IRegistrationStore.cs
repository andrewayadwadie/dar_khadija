using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>Phones that were proven by a code and have no account yet.</summary>
public interface IRegistrationStore
{
    Task<string> IssueAsync(PhoneNumber phone, CancellationToken cancellationToken);

    /// <summary>Uses the token up. Of two requests at the same moment one gets the phone.</summary>
    Task<Result<PhoneNumber>> TakeAsync(string token, CancellationToken cancellationToken);
}
