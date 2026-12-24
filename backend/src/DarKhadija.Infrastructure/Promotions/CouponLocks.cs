using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Promotions;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Promotions;

/// <summary>Locks first and reads second, like <see cref="Settings.SettingsLock"/>.</summary>
internal sealed class CouponLocks(AppDbContext db) : ICouponLocks
{
    public async Task<Coupon?> LockAsync(int couponId, CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlAsync(
            $"SELECT Id FROM Coupons WITH (UPDLOCK, ROWLOCK) WHERE Id = {couponId}", cancellationToken);
        return await db.Coupons.SingleOrDefaultAsync(coupon => coupon.Id == couponId, cancellationToken);
    }
}
