using DarKhadija.Domain.Auth;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Sessions;

/// <summary>What the sessions of admins and of customers have in common.</summary>
internal static class SessionTokenQueries
{
    /// <returns>How many tokens were still open.</returns>
    public static Task<int> EndAsync<T>(
        this IQueryable<T> sessions, RevokeReason reason, DateTime now, CancellationToken cancellationToken)
        where T : SessionToken
    {
        DateTime? endedAt = now;
        RevokeReason? why = reason;
        return sessions.Where(token => token.RevokedAt == null).ExecuteUpdateAsync(
            set => set.SetProperty(token => token.RevokedAt, endedAt).SetProperty(token => token.RevokeReason, why),
            cancellationToken);
    }
}
