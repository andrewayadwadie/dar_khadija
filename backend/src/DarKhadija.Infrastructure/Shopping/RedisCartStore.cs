using System.Globalization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Shopping;

/// <summary>
/// Guest bags: a hash of variant id → "quantity|priceSeen|addedAt", and "_coupon" → the code she applied. While Redis
/// is down its exceptions become SERVICE_UNAVAILABLE.
/// </summary>
internal sealed class RedisCartStore(IConnectionMultiplexer redis, IOptions<RedisCacheOptions> options) : ICartStore
{
    /// <summary>No variant id, so the scripts below take it for neither a line nor pieces.</summary>
    private const string Coupon = "_coupon";

    private const int Changed = -1;

    private const int Full = -2;

    private const string SaveLine = """
        local held = redis.call('HGET', KEYS[1], ARGV[1])
        local before = held and tonumber(string.match(held, '^%d+')) or 0
        if before ~= tonumber(ARGV[2]) then return -1 end
        local lines, pieces = 0, 0
        local all = redis.call('HGETALL', KEYS[1])
        for index = 1, #all, 2 do
          if string.match(all[index], '^%d+$') then
            lines = lines + 1
            pieces = pieces + tonumber(string.match(all[index + 1], '^%d+'))
          end
        end
        if not held and lines >= tonumber(ARGV[5]) then return -2 end
        redis.call('HSET', KEYS[1], ARGV[1], ARGV[3] .. ARGV[4])
        redis.call('PEXPIRE', KEYS[1], ARGV[6])
        redis.call('PEXPIRE', KEYS[2], ARGV[6])
        return pieces - before + tonumber(ARGV[3])
        """;

    private const string RemoveLines = """
        redis.call('HDEL', KEYS[1], unpack(ARGV, 2))
        redis.call('PEXPIRE', KEYS[1], ARGV[1])
        redis.call('PEXPIRE', KEYS[2], ARGV[1])
        """;

    private const string SaveCoupon = """
        if ARGV[3] == '' then redis.call('HDEL', KEYS[1], ARGV[2]) else redis.call('HSET', KEYS[1], ARGV[2], ARGV[3]) end
        redis.call('PEXPIRE', KEYS[1], ARGV[1])
        redis.call('PEXPIRE', KEYS[2], ARGV[1])
        """;

    public async Task<StoredCart> ReadAsync(ShopperId shopper, CancellationToken cancellationToken)
    {
        var fields = await redis.GetDatabase().HashGetAllAsync(KeyOf(shopper)).WaitAsync(cancellationToken);
        return new StoredCart(
            [.. fields
                .Where(field => field.Name.TryParse(out int _))
                .Select(field => Parse((int)field.Name, field.Value))
                .OrderByDescending(line => line.AddedAt).ThenByDescending(line => line.VariantId)],
            fields.FirstOrDefault(field => field.Name == Coupon).Value);
    }

    public async Task<CartLine?> FindAsync(ShopperId shopper, int variantId, CancellationToken cancellationToken)
    {
        var value = await redis.GetDatabase().HashGetAsync(KeyOf(shopper), variantId).WaitAsync(cancellationToken);
        return value.IsNull ? null : Parse(variantId, value);
    }

    public async Task<CartSave> SaveAsync(
        ShopperId shopper, CartLine line, int expectedQuantity, CancellationToken cancellationToken)
    {
        var rest = string.Create(CultureInfo.InvariantCulture, $"|{line.PriceSeen}|{GuestKeys.ToUnixMs(line.AddedAt)}");
        var answer = (int)await redis.GetDatabase().ScriptEvaluateAsync(
            SaveLine,
            KeysOf(shopper),
            [line.VariantId, expectedQuantity, line.Quantity, rest, CartLimits.MaxLines, GuestKeys.LifetimeMs])
            .WaitAsync(cancellationToken);
        return answer switch
        {
            Changed => new CartSave(CartSaveOutcome.Changed, 0),
            Full => new CartSave(CartSaveOutcome.Full, 0),
            _ => new CartSave(CartSaveOutcome.Saved, answer),
        };
    }

    public Task RemoveAsync(ShopperId shopper, IReadOnlyCollection<int> variantIds, CancellationToken cancellationToken) =>
        redis.GetDatabase().ScriptEvaluateAsync(
            RemoveLines, KeysOf(shopper), [GuestKeys.LifetimeMs, .. variantIds.Select(id => (RedisValue)id)])
            .WaitAsync(cancellationToken);

    public Task SaveCouponAsync(ShopperId shopper, string? code, CancellationToken cancellationToken) =>
        redis.GetDatabase().ScriptEvaluateAsync(SaveCoupon, KeysOf(shopper), [GuestKeys.LifetimeMs, Coupon, code ?? ""])
            .WaitAsync(cancellationToken);

    public Task KeepAsync(ShopperId shopper, CancellationToken cancellationToken) =>
        redis.GetDatabase().KeyExpireAsync(KeyOf(shopper), GuestKeys.Lifetime).WaitAsync(cancellationToken);

    private static CartLine Parse(int variantId, RedisValue value)
    {
        var parts = value.ToString().Split('|');
        return new CartLine(
            variantId,
            int.Parse(parts[0], CultureInfo.InvariantCulture),
            decimal.Parse(parts[1], CultureInfo.InvariantCulture),
            DateTimeOffset.FromUnixTimeMilliseconds(long.Parse(parts[2], CultureInfo.InvariantCulture)).UtcDateTime);
    }

    private RedisKey KeyOf(ShopperId shopper) => GuestKeys.Cart(options.Value, shopper);

    private RedisKey[] KeysOf(ShopperId shopper) => [KeyOf(shopper), GuestKeys.Favorites(options.Value, shopper)];
}
