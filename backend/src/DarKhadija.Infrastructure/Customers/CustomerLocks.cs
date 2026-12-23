using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Customers;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Customers;

internal sealed class CustomerLocks(AppDbContext db) : ICustomerLocks
{
    public Task<Customer?> LockAsync(int customerId, CancellationToken cancellationToken) => db.Customers
        .FromSql($"SELECT * FROM Customers WITH (UPDLOCK, ROWLOCK) WHERE Id = {customerId}")
        .SingleOrDefaultAsync(cancellationToken);
}
