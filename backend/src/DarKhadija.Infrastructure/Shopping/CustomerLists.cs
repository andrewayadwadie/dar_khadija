using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Shopping;

internal sealed class CustomerLists(AppDbContext db) : ICustomerLists
{
    /// <summary>The lines of a bag go with it.</summary>
    public async Task DeleteAsync(int customerId, CancellationToken cancellationToken)
    {
        await db.Set<Cart>().Where(cart => cart.CustomerId == customerId).ExecuteDeleteAsync(cancellationToken);
        await db.Set<Favorite>().Where(favorite => favorite.CustomerId == customerId).ExecuteDeleteAsync(cancellationToken);
    }
}
