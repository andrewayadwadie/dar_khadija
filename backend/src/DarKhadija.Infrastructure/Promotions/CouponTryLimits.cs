using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;
using DarKhadija.Infrastructure.Customers;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Promotions;

/// <summary>
/// Two counters of ten minutes, like those of <see cref="OtpLimits"/>: the clock decides when they end, and the lifetime in
/// Redis only cleans up.
/// </summary>
internal sealed class CouponTryLimits(IConnectionMultiplexer redis, CustomerKeys keys, IClock clock) : ICouponTryLimits
{
    private const int PerShopper = 10;

    /// <summary>Many phones of one mobile network share an address.</summary>
    private const int PerAddress = 100;

    private static readonly TimeSpan Window = TimeSpan.FromMinutes(10);

    // Answers 0, or how long to wait. Nothing is written before both agree.
    private const string CountTry = """
        local now = tonumber(ARGV[1])
        local counts, ends = {}, {}
        for index = 1, 2 do
          local held = redis.call('HMGET', KEYS[index], 'count', 'until')
          local open = held[1] and tonumber(held[2]) > now
          counts[index] = open and tonumber(held[1]) or 0
          ends[index] = open and tonumber(held[2]) or now + tonumber(ARGV[2])
          if counts[index] >= tonumber(ARGV[index + 2]) then return ends[index] - now end
        end
        for index = 1, 2 do
          redis.call('HSET', KEYS[index], 'count', counts[index] + 1, 'until', ends[index])
          redis.call('PEXPIRE', KEYS[index], ARGV[2])
        end
        return 0
        """;

    // The last one takes its counter along, so the ten minutes begin with the first code that is not valid.
    private const string GiveBack = """
        for index = 1, 2 do
          if tonumber(redis.call('HGET', KEYS[index], 'count') or 0) > 1 then
            redis.call('HINCRBY', KEYS[index], 'count', -1)
          else
            redis.call('DEL', KEYS[index])
          end
        end
        """;

    public async Task<TimeSpan?> CountAsync(ShopperId shopper, string address, CancellationToken cancellationToken)
    {
        var wait = (long)await redis.GetDatabase().ScriptEvaluateAsync(
            CountTry, KeysOf(shopper, address), [clock.UnixMs(), (long)Window.TotalMilliseconds, PerShopper, PerAddress])
            .WaitAsync(cancellationToken);
        return wait == 0 ? null : TimeSpan.FromMilliseconds(wait);
    }

    public Task GiveBackAsync(ShopperId shopper, string address, CancellationToken cancellationToken) =>
        redis.GetDatabase().ScriptEvaluateAsync(GiveBack, KeysOf(shopper, address)).WaitAsync(cancellationToken);

    private RedisKey[] KeysOf(ShopperId shopper, string address) => [keys.CouponTriesOf(shopper), keys.CouponTriesFrom(address)];
}
