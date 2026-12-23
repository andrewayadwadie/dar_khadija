using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Orders;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Orders;

/// <summary>
/// Locks first and reads second, like <see cref="Settings.SettingsLock"/>: in one FromSql EF Core looks for the
/// governorate's name under its default column names.
/// </summary>
internal sealed class OrderLocks(AppDbContext db) : IOrderLocks
{
    public async Task<Order?> LockAsync(int orderId, CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlAsync(
            $"SELECT Id FROM Orders WITH (UPDLOCK, ROWLOCK) WHERE Id = {orderId}", cancellationToken);
        return await db.Orders
            .Include(order => order.Items)
            .SingleOrDefaultAsync(order => order.Id == orderId, cancellationToken);
    }
}
