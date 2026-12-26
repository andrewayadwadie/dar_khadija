using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>For tests of what a blocked customer can still do. How an admin blocks her has tests of its own (015).</summary>
internal static class Blocks
{
    /// <summary>
    /// Blocks every customer, straight in the database and also inside a transaction, so that a test can hold her row.
    /// The first admin did it: without one the database refuses the block.
    /// </summary>
    public static Task<int> BlockAsync(this AppDbContext db, DateTime now) => db.Customers.ExecuteUpdateAsync(
        set => set
            .SetProperty(customer => customer.IsBlocked, true)
            .SetProperty(customer => customer.BlockReason, "Fake orders")
            .SetProperty(customer => customer.BlockedAt, now)
            .SetProperty(customer => customer.BlockedByAdminId, _ => db.AdminUsers.Min(admin => (int?)admin.Id)),
        TestContext.Current.CancellationToken);
}
