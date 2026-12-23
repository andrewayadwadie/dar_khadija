using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Customers;

internal sealed class RegistrationLock(AppDbContext db) : IRegistrationLock
{
    public Task<bool> IsTakenAsync(PhoneNumber phone, CancellationToken cancellationToken) => db.Customers
        .FromSql($"SELECT * FROM Customers WITH (UPDLOCK, HOLDLOCK) WHERE PhoneE164 = {phone.Value}")
        .AnyAsync(cancellationToken);
}
