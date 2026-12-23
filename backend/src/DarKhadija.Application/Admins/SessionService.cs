using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Admins.Profile;
using DarKhadija.Application.Sessions;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auth;

namespace DarKhadija.Application.Admins;

/// <param name="RefreshToken">For the HttpOnly cookie only, never for a response body.</param>
public sealed record Session(
    string AccessToken, int ExpiresIn, string RefreshToken, DateTime RefreshExpiresAt, AdminProfile Admin);

/// <summary>Starts, renews and ends sessions. The caller must hold the lock on the admin.</summary>
internal sealed class SessionService(IAppDbContext db, ITokenService tokens, IClock clock, ICurrentAdmin current)
{
    public Session Start(AdminUser admin)
    {
        var raw = tokens.CreateRefreshToken();
        return Add(admin, raw, RefreshToken.StartSession(admin.Id, raw.Hash, clock.UtcNow, current.Ip, current.UserAgent));
    }

    public Session Renew(AdminUser admin, RefreshToken token)
    {
        var raw = tokens.CreateRefreshToken();
        return Add(admin, raw, token.Replace(raw.Hash, clock.UtcNow, current.Ip, current.UserAgent));
    }

    public Task<int> EndAsync(int adminId, Guid sessionId, RevokeReason reason, CancellationToken cancellationToken) =>
        db.RefreshTokens.Where(token => token.AdminUserId == adminId && token.FamilyId == sessionId)
            .EndAsync(reason, clock.UtcNow, cancellationToken);

    /// <param name="keep">A session that continues, such as the one making the request.</param>
    public Task<int> EndAllAsync(
        int adminId, RevokeReason reason, CancellationToken cancellationToken, Guid? keep = null) =>
        db.RefreshTokens.Where(token => token.AdminUserId == adminId && token.FamilyId != keep)
            .EndAsync(reason, clock.UtcNow, cancellationToken);

    private Session Add(AdminUser admin, RawRefreshToken raw, RefreshToken token)
    {
        db.RefreshTokens.Add(token);
        var access = tokens.CreateAccessToken(admin.Id, token.FamilyId);
        return new Session(access.Value, access.ExpiresIn, raw.Value, token.ExpiresAt, AdminProfile.Of(admin));
    }
}
