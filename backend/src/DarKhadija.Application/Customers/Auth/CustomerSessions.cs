using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Sessions;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Customers;

namespace DarKhadija.Application.Customers.Auth;

/// <summary>For the HttpOnly cookies only, never for a response body.</summary>
/// <param name="EndsAt">When the session ends if she does not come back.</param>
public sealed record CustomerSession(string AccessToken, string RefreshToken, DateTime EndsAt);

/// <summary>Starts, renews and ends sessions. The caller must hold the lock on the customer.</summary>
internal sealed class CustomerSessions(IAppDbContext db, ITokenService tokens, IClock clock, ICurrentCustomer current)
{
    public CustomerSession Start(Customer customer)
    {
        var raw = tokens.CreateRefreshToken();
        return Add(raw, CustomerRefreshToken.StartSession(customer.Id, raw.Hash, clock.UtcNow, current.Ip, current.UserAgent));
    }

    public CustomerSession Renew(CustomerRefreshToken token)
    {
        var raw = tokens.CreateRefreshToken();
        return Add(raw, token.Replace(raw.Hash, clock.UtcNow, current.Ip, current.UserAgent));
    }

    public Task<int> EndAsync(int customerId, Guid sessionId, RevokeReason reason, CancellationToken cancellationToken) =>
        db.CustomerRefreshTokens.Where(token => token.CustomerId == customerId && token.FamilyId == sessionId)
            .EndAsync(reason, clock.UtcNow, cancellationToken);

    /// <param name="keep">A session that continues, such as the one making the request.</param>
    public Task<int> EndAllAsync(
        int customerId, RevokeReason reason, CancellationToken cancellationToken, Guid? keep = null) =>
        db.CustomerRefreshTokens.Where(token => token.CustomerId == customerId && token.FamilyId != keep)
            .EndAsync(reason, clock.UtcNow, cancellationToken);

    private CustomerSession Add(RawRefreshToken raw, CustomerRefreshToken token)
    {
        db.CustomerRefreshTokens.Add(token);
        return new CustomerSession(
            tokens.CreateCustomerToken(token.CustomerId, token.FamilyId).Value, raw.Value, token.ExpiresAt);
    }
}
