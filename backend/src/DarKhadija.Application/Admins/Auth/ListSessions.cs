using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Auth;

/// <summary>Where the signed-in admin is signed in (016, US5): the session she is using first, then the newest.</summary>
public sealed record ListSessions : IQuery<IReadOnlyList<AdminSessionView>>;

/// <param name="Id">Names the session and opens nothing.</param>
/// <param name="Browser">Null when it is not known, like <paramref name="System"/>.</param>
/// <param name="Ip">Where it was last renewed from.</param>
/// <param name="LastActiveAt">When it was last renewed, so up to 15 minutes old.</param>
public sealed record AdminSessionView(
    Guid Id, string? Browser, string? System, string? Ip, DateTime SignedInAt, DateTime LastActiveAt, bool IsCurrent);

internal sealed class ListSessionsHandler(IAppDbContext db, ICurrentAdmin current, IClock clock)
    : IQueryHandler<ListSessions, IReadOnlyList<AdminSessionView>>
{
    public async Task<Result<IReadOnlyList<AdminSessionView>>> HandleAsync(ListSessions query, CancellationToken cancellationToken)
    {
        if (current.Id is not { } id)
        {
            return AdminErrors.SessionEnded;
        }

        // The tokens that SessionCheck accepts. A session has two of them when two tabs renewed it together.
        var now = clock.UtcNow;
        var open = await db.RefreshTokens
            .Where(token => token.AdminUserId == id && token.RevokedAt == null && token.ExpiresAt > now)
            .Select(token => new
            {
                token.Id,
                token.FamilyId,
                token.CreatedAt,
                token.CreatedByIp,
                token.UserAgent,
                SignedInAt = db.RefreshTokens.Where(first => first.FamilyId == token.FamilyId).Min(first => first.CreatedAt),
            })
            .ToListAsync(cancellationToken);

        return open.GroupBy(token => token.FamilyId)
            .Select(session => session.MaxBy(token => token.Id)!)
            .OrderByDescending(token => token.FamilyId == current.SessionId)
            .ThenByDescending(token => token.SignedInAt)
            .ThenByDescending(token => token.Id)
            .Select(token =>
            {
                var (browser, system) = UserAgentName.Of(token.UserAgent);
                return new AdminSessionView(
                    token.FamilyId, browser, system, token.CreatedByIp, token.SignedInAt, token.CreatedAt,
                    IsCurrent: token.FamilyId == current.SessionId);
            })
            .ToList();
    }
}
