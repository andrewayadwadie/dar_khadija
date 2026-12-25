using DarKhadija.Application.Abstractions;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Reviews;

/// <summary>The sequence of <see cref="Persistence.Configurations.ReviewConfiguration.GuestNumbers"/>.</summary>
internal sealed class GuestNumbers(AppDbContext db) : IGuestNumbers
{
    // As a list, because SQL Server does not allow NEXT VALUE FOR inside the query that EF Core would write around it.
    public async Task<int> NextAsync(CancellationToken cancellationToken) => (await db.Database
        .SqlQuery<int>($"SELECT NEXT VALUE FOR ReviewGuestNumbers AS Value").ToListAsync(cancellationToken)).Single();
}
