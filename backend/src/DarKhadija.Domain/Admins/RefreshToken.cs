using DarKhadija.Domain.Auth;

namespace DarKhadija.Domain.Admins;

/// <summary>One link in an admin's session.</summary>
public sealed class RefreshToken : SessionToken
{
    public static readonly TimeSpan IdleLifetime = TimeSpan.FromDays(7);

    private static readonly SessionLifetime Lifetime = new(IdleLifetime, TimeSpan.FromDays(30));

    private RefreshToken()
    {
    }

    private RefreshToken(int adminUserId, string tokenHash, DateTime now, string? ip, string? userAgent)
        : base(Lifetime, tokenHash, now, ip, userAgent) => AdminUserId = adminUserId;

    private RefreshToken(RefreshToken replaced, string tokenHash, DateTime now, string? ip, string? userAgent)
        : base(replaced, Lifetime, tokenHash, now, ip, userAgent) => AdminUserId = replaced.AdminUserId;

    public int AdminUserId { get; private set; }

    public static RefreshToken StartSession(int adminUserId, string tokenHash, DateTime now, string? ip, string? userAgent) =>
        new(adminUserId, tokenHash, now, ip, userAgent);

    /// <summary>The next token of the same session. Call only when the session may continue.</summary>
    public RefreshToken Replace(string newTokenHash, DateTime now, string? ip, string? userAgent) =>
        new(this, newTokenHash, now, ip, userAgent);
}
