using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Shopping;

internal sealed class GuestLists(
    AppDbContext db, SqlCartStore carts, IClock clock, IConnectionMultiplexer redis, IOptions<RedisCacheOptions> options)
    : IGuestLists
{
    public async Task SaveMergedCartAsync(int customerId, StoredCart merged, CancellationToken cancellationToken)
    {
        var cart = await carts.GetOrCreateAsync(customerId, cancellationToken);
        var items = await db.Set<CartItem>().Where(item => item.Cart.CustomerId == customerId)
            .ToDictionaryAsync(item => item.VariantId, cancellationToken);
        foreach (var line in merged.Lines)
        {
            if (items.TryGetValue(line.VariantId, out var item))
            {
                item.Update(line.Quantity, line.PriceSeen);
            }
            else
            {
                db.Add(new CartItem(cart, line));
            }
        }

        cart.UseCoupon(merged.CouponCode);
        cart.Changed(clock.UtcNow);
        await db.SaveChangesAsync(cancellationToken);
    }

    public Task DeleteAsync(ShopperId guest) => redis.GetDatabase()
        .KeyDeleteAsync([GuestKeys.Cart(options.Value, guest), GuestKeys.Favorites(options.Value, guest)]);
}
