using DarKhadija.Application.Abstractions;
using DarKhadija.Infrastructure.Customers;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Shopping;

/// <param name="Key">Names nobody, see <see cref="CustomerKeys"/>.</param>
internal readonly record struct WindowCounter(RedisKey Key, int Limit, TimeSpan Window);

/// <summary>
/// Counters that must all agree, each with a window of its own that starts with the first count: the clock decides when
/// they end, and the lifetime in Redis only cleans up.
/// </summary>
internal sealed class WindowCounters(IConnectionMultiplexer redis, IClock clock)
{
    // Answers 0, or how long to wait until all agree. Nothing is written before they do.
    private const string CountOnce = """
        local now = tonumber(ARGV[1])
        local counts, ends, wait = {}, {}, 0
        for index = 1, #KEYS do
          local limit, window = tonumber(ARGV[index * 2]), tonumber(ARGV[index * 2 + 1])
          local held = redis.call('HMGET', KEYS[index], 'count', 'until')
          local open = held[1] and tonumber(held[2]) > now
          counts[index] = open and tonumber(held[1]) or 0
          ends[index] = open and tonumber(held[2]) or now + window
          if counts[index] >= limit then wait = math.max(wait, ends[index] - now) end
        end
        if wait > 0 then return wait end
        for index = 1, #KEYS do
          redis.call('HSET', KEYS[index], 'count', counts[index] + 1, 'until', ends[index])
          redis.call('PEXPIRE', KEYS[index], ARGV[index * 2 + 1])
        end
        return 0
        """;

    /// <summary>Counts one in all of them, or in none and answers how long to wait.</summary>
    public async Task<TimeSpan?> CountAsync(IReadOnlyCollection<WindowCounter> counters, CancellationToken cancellationToken)
    {
        RedisKey[] keys = [.. counters.Select(counter => counter.Key)];
        RedisValue[] values =
            [clock.UnixMs(), .. counters.SelectMany(counter => (RedisValue[])[counter.Limit, (long)counter.Window.TotalMilliseconds])];
        var wait = (long)await redis.GetDatabase().ScriptEvaluateAsync(CountOnce, keys, values).WaitAsync(cancellationToken);
        return wait == 0 ? null : TimeSpan.FromMilliseconds(wait);
    }
}
