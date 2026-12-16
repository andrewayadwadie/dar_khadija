using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Admins;

public enum RefreshTokenState
{
    Valid,

    /// <summary>Replaced a moment ago: two tabs renewed together. Accepted while the session lives.</summary>
    JustReplaced,

    /// <summary>Replaced earlier, so somebody else may hold a copy. The whole session must end.</summary>
    Reused,

    /// <summary>Signed out, revoked or expired.</summary>
    Ended,
}

public enum RevokeReason : byte
{
    Replaced = 1,
    SignedOut = 2,
    SignedOutEverywhere = 3,
    Reused = 4,
    Deactivated = 5,
    PasswordChanged = 6,
    TwoFactorTurnedOff = 7,
}

/// <summary>One link in a session. All tokens of one sign-in share a <see cref="FamilyId"/>.</summary>
public sealed class RefreshToken : Entity<long>
{
    public const int MaxUserAgentLength = 256;

    /// <summary>Sliding: each renewal starts it again.</summary>
    public static readonly TimeSpan IdleLifetime = TimeSpan.FromDays(7);

    /// <summary>Counted from sign-in and never extended.</summary>
    public static readonly TimeSpan SessionLifetime = TimeSpan.FromDays(30);

    public static readonly TimeSpan ReplacementGrace = TimeSpan.FromSeconds(30);

    private RefreshToken()
    {
    }

    public int AdminUserId { get; private set; }

    public string TokenHash { get; private set; } = "";

    public Guid FamilyId { get; private set; }

    public DateTime ExpiresAt { get; private set; }

    public DateTime SessionExpiresAt { get; private set; }

    public DateTime CreatedAt { get; private set; }

    public string? CreatedByIp { get; private set; }

    public string? UserAgent { get; private set; }

    public DateTime? RevokedAt { get; private set; }

    public string? ReplacedByTokenHash { get; private set; }

    public RevokeReason? RevokeReason { get; private set; }

    public static RefreshToken StartSession(int adminUserId, string tokenHash, DateTime now, string? ip, string? userAgent) =>
        Create(adminUserId, Guid.NewGuid(), now + SessionLifetime, tokenHash, now, ip, userAgent);

    public RefreshTokenState StateAt(DateTime now)
    {
        if (ReplacedByTokenHash is not null)
        {
            return now - RevokedAt < ReplacementGrace ? RefreshTokenState.JustReplaced : RefreshTokenState.Reused;
        }

        return RevokedAt is null && now < ExpiresAt ? RefreshTokenState.Valid : RefreshTokenState.Ended;
    }

    /// <summary>The next token of the same session. Call only when the session may continue.</summary>
    public RefreshToken Replace(string newTokenHash, DateTime now, string? ip, string? userAgent)
    {
        if (ReplacedByTokenHash is null)
        {
            RevokedAt = now;
            ReplacedByTokenHash = newTokenHash;
            RevokeReason = Admins.RevokeReason.Replaced;
        }

        return Create(AdminUserId, FamilyId, SessionExpiresAt, newTokenHash, now, ip, userAgent);
    }

    private static RefreshToken Create(
        int adminUserId, Guid familyId, DateTime sessionExpiresAt, string tokenHash, DateTime now, string? ip, string? userAgent)
    {
        var idleEnd = now + IdleLifetime;
        return new RefreshToken
        {
            AdminUserId = adminUserId,
            FamilyId = familyId,
            TokenHash = tokenHash,
            CreatedAt = now,
            ExpiresAt = idleEnd < sessionExpiresAt ? idleEnd : sessionExpiresAt,
            SessionExpiresAt = sessionExpiresAt,
            CreatedByIp = ip,
            UserAgent = userAgent is { Length: > MaxUserAgentLength } ? userAgent[..MaxUserAgentLength] : userAgent,
        };
    }
}
