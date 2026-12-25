using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;
using DarKhadija.Infrastructure.Customers;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Reviews;

/// <summary>
/// Two counters, each with a window of its own, like those of <see cref="Promotions.CouponTryLimits"/>: the clock decides
/// when they end, and the lifetime in Redis only cleans up.
/// </summary>
internal sealed class ReviewLimits(IConnectionMultiplexer redis, CustomerKeys keys, ReviewSettings settings, IClock clock) : IReviewLimits
{
    private static readonly TimeSpan Hour = TimeSpan.FromHours(1);

    private static readonly TimeSpan Day = TimeSpan.FromDays(1);

    // Answers 0, or how long to wait until both agree. Nothing is written before they do.
    private const string CountSent = """
        local now = tonumber(ARGV[1])
        local counts, ends, wait = {}, {}, 0
        for index = 1, 2 do
          local limit, window = tonumber(ARGV[index * 2]), tonumber(ARGV[index * 2 + 1])
          local held = redis.call('HMGET', KEYS[index], 'count', 'until')
          local open = held[1] and tonumber(held[2]) > now
          counts[index] = open and tonumber(held[1]) or 0
          ends[index] = open and tonumber(held[2]) or now + window
          if counts[index] >= limit then wait = math.max(wait, ends[index] - now) end
        end
        if wait > 0 then return wait end
        for index = 1, 2 do
          redis.call('HSET', KEYS[index], 'count', counts[index] + 1, 'until', ends[index])
          redis.call('PEXPIRE', KEYS[index], ARGV[index * 2 + 1])
        end
        return 0
        """;

    public async Task<TimeSpan?> CountAsync(ShopperId shopper, string address, CancellationToken cancellationToken)
    {
        var (limit, window) = shopper.CustomerId is null
            ? (settings.SendsPerGuestPerHour, Hour)
            : (settings.SendsPerCustomerPerDay, Day);
        var wait = (long)await redis.GetDatabase().ScriptEvaluateAsync(
            CountSent,
            [keys.ReviewSendsOf(shopper), keys.ReviewSendsFrom(address)],
            [clock.UnixMs(), limit, (long)window.TotalMilliseconds, settings.SendsPerAddressPerHour, (long)Hour.TotalMilliseconds])
            .WaitAsync(cancellationToken);
        return wait == 0 ? null : TimeSpan.FromMilliseconds(wait);
    }
}
