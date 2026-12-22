using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Shopping;

/// <summary>
/// Guest favourites: a sorted set of product ids, scored by the time they were saved. While Redis is down its
/// exceptions become SERVICE_UNAVAILABLE.
/// </summary>
internal sealed class RedisFavoritesStore(IConnectionMultiplexer redis, IOptions<RedisCacheOptions> options) : IFavoritesStore
{
    // Products saved together get times one millisecond apart, to keep their order.
    private const string SaveProducts = """
        local room = tonumber(ARGV[1]) - redis.call('ZCARD', KEYS[1])
        local saved = 1
        for index = 4, #ARGV do
          if not redis.call('ZSCORE', KEYS[1], ARGV[index]) then
            if room > 0 then
              redis.call('ZADD', KEYS[1], tonumber(ARGV[2]) - (index - 4), ARGV[index])
              room = room - 1
            else
              saved = 0
            end
          end
        end
        redis.call('PEXPIRE', KEYS[1], ARGV[3])
        redis.call('PEXPIRE', KEYS[2], ARGV[3])
        return saved
        """;

    private const string RemoveProduct = """
        redis.call('ZREM', KEYS[1], ARGV[1])
        redis.call('PEXPIRE', KEYS[1], ARGV[2])
        redis.call('PEXPIRE', KEYS[2], ARGV[2])
        """;

    public async Task<IReadOnlyList<int>> ReadAsync(ShopperId shopper, CancellationToken cancellationToken)
    {
        var products = await redis.GetDatabase().SortedSetRangeByRankAsync(KeyOf(shopper), order: Order.Descending)
            .WaitAsync(cancellationToken);
        return [.. products.Select(product => (int)product)];
    }

    public async Task<bool> SaveAsync(
        ShopperId shopper, IReadOnlyList<int> newestFirst, DateTime savedAt, CancellationToken cancellationToken) =>
        (int)await redis.GetDatabase().ScriptEvaluateAsync(
            SaveProducts,
            KeysOf(shopper),
            [
                CartLimits.MaxFavorites, GuestKeys.ToUnixMs(savedAt), GuestKeys.LifetimeMs,
                .. newestFirst.Select(product => (RedisValue)product),
            ]).WaitAsync(cancellationToken) == 1;

    public Task RemoveAsync(ShopperId shopper, int productId, CancellationToken cancellationToken) =>
        redis.GetDatabase().ScriptEvaluateAsync(RemoveProduct, KeysOf(shopper), [productId, GuestKeys.LifetimeMs])
            .WaitAsync(cancellationToken);

    public Task KeepAsync(ShopperId shopper, CancellationToken cancellationToken) =>
        redis.GetDatabase().KeyExpireAsync(KeyOf(shopper), GuestKeys.Lifetime).WaitAsync(cancellationToken);

    private RedisKey KeyOf(ShopperId shopper) => GuestKeys.Favorites(options.Value, shopper);

    private RedisKey[] KeysOf(ShopperId shopper) => [KeyOf(shopper), GuestKeys.Cart(options.Value, shopper)];
}
