using DarKhadija.Domain.Auth;

namespace DarKhadija.Domain.Customers;

/// <summary>One link in a customer's session. It lasts 30 days after her last visit, at most a year (010, FR-004).</summary>
public sealed class CustomerRefreshToken : SessionToken
{
    private static readonly SessionLifetime Lifetime = new(TimeSpan.FromDays(30), TimeSpan.FromDays(365));

    private CustomerRefreshToken()
    {
    }

    private CustomerRefreshToken(int customerId, string tokenHash, DateTime now, string? ip, string? userAgent)
        : base(Lifetime, tokenHash, now, ip, userAgent) => CustomerId = customerId;

    private CustomerRefreshToken(CustomerRefreshToken replaced, string tokenHash, DateTime now, string? ip, string? userAgent)
        : base(replaced, Lifetime, tokenHash, now, ip, userAgent) => CustomerId = replaced.CustomerId;

    public int CustomerId { get; private set; }

    public static CustomerRefreshToken StartSession(int customerId, string tokenHash, DateTime now, string? ip, string? userAgent) =>
        new(customerId, tokenHash, now, ip, userAgent);

    /// <inheritdoc cref="Admins.RefreshToken.Replace"/>
    public CustomerRefreshToken Replace(string newTokenHash, DateTime now, string? ip, string? userAgent) =>
        new(this, newTokenHash, now, ip, userAgent);
}
