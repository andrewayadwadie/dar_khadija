using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>
/// Writes that must stay although the command fails and is rolled back. They use their own connection,
/// so never call this after locking the same admin: it would wait for a lock this request holds.
/// </summary>
public interface ISecurityJournal
{
    /// <summary>Counts and records a wrong password or code, and locks the account when it was one too many.</summary>
    /// <returns>AUTH_LOCKED when the account was already locked, otherwise <paramref name="error"/>.</returns>
    Task<Error> RefuseAsync(int adminId, Error error, CancellationToken cancellationToken);

    /// <summary>The same limit, record and answers for an email that belongs to nobody.</summary>
    Task<Error> RefuseUnknownEmailAsync(string email, Error error, CancellationToken cancellationToken);

    /// <summary>Ends the whole session because an old refresh token came back.</summary>
    Task EndReusedSessionAsync(int adminId, Guid sessionId, CancellationToken cancellationToken);
}
