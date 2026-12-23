using DarKhadija.Application.Abstractions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Auth;

/// <summary>
/// Runs on every request of a signed-in customer, so logout, blocking and deletion work at once instead of when
/// the access token expires. Not a query, because those are logged one by one.
/// </summary>
public sealed class CustomerSessionCheck(IAppDbContext db, IClock clock)
{
    public Task<bool> MayContinueAsync(int customerId, Guid sessionId, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        return db.Customers.AnyAsync(
            customer => customer.Id == customerId && !customer.IsBlocked && customer.DeletedAt == null
                && db.CustomerRefreshTokens.Any(token => token.FamilyId == sessionId && token.CustomerId == customerId
                    && token.RevokedAt == null && token.ExpiresAt > now),
            cancellationToken);
    }
}
