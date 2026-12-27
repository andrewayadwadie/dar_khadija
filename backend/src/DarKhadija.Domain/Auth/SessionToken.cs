using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Auth;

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
    PhoneChanged = 8,
    Blocked = 9,

    /// <summary>She ended it from the list of her sessions (016).</summary>
    EndedFromList = 10,
}

/// <param name="Idle">Sliding: each renewal starts it again.</param>
/// <param name="Longest">Counted from sign-in and never extended.</param>
public sealed record SessionLifetime(TimeSpan Idle, TimeSpan Longest);

/// <summary>
/// One link in a session, for admins and customers alike. All tokens of one sign-in share a <see cref="FamilyId"/>.
/// </summary>
public abstract class SessionToken : Entity<long>
{
    public const int MaxUserAgentLength = 256;

    public static readonly TimeSpan ReplacementGrace = TimeSpan.FromSeconds(30);

    private protected SessionToken()
    {
    }

    /// <summary>The first token of a new session.</summary>
    private protected SessionToken(SessionLifetime lifetime, string tokenHash, DateTime now, string? ip, string? userAgent)
        : this(lifetime, Guid.NewGuid(), now + lifetime.Longest, tokenHash, now, ip, userAgent)
    {
    }

    /// <summary>The next token of the session of <paramref name="replaced"/>, which is used up by this.</summary>
    private protected SessionToken(
        SessionToken replaced, SessionLifetime lifetime, string tokenHash, DateTime now, string? ip, string? userAgent)
        : this(lifetime, replaced.FamilyId, replaced.SessionExpiresAt, tokenHash, now, ip, userAgent) =>
        replaced.MarkReplaced(tokenHash, now);

    private SessionToken(
        SessionLifetime lifetime, Guid familyId, DateTime sessionExpiresAt, string tokenHash, DateTime now, string? ip, string? userAgent)
    {
        var idleEnd = now + lifetime.Idle;
        FamilyId = familyId;
        TokenHash = tokenHash;
        CreatedAt = now;
        ExpiresAt = idleEnd < sessionExpiresAt ? idleEnd : sessionExpiresAt;
        SessionExpiresAt = sessionExpiresAt;
        CreatedByIp = ip;
        UserAgent = userAgent is { Length: > MaxUserAgentLength } ? userAgent[..MaxUserAgentLength] : userAgent;
    }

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

    public RefreshTokenState StateAt(DateTime now)
    {
        if (ReplacedByTokenHash is not null)
        {
            return now - RevokedAt < ReplacementGrace ? RefreshTokenState.JustReplaced : RefreshTokenState.Reused;
        }

        return RevokedAt is null && now < ExpiresAt ? RefreshTokenState.Valid : RefreshTokenState.Ended;
    }

    /// <summary>A second tab that comes a moment later does not start the grace period again.</summary>
    private void MarkReplaced(string newTokenHash, DateTime now)
    {
        if (ReplacedByTokenHash is null)
        {
            RevokedAt = now;
            ReplacedByTokenHash = newTokenHash;
            RevokeReason = Auth.RevokeReason.Replaced;
        }
    }
}
