using DarKhadija.Application.Storefront.Newsletter;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Newsletter;

internal sealed class NewsletterRateLimit(IConnectionMultiplexer redis, IOptions<RedisCacheOptions> options)
    : INewsletterRateLimit
{
    // Start the window on the first attempt. Rejections do not extend it.
    private const string CountAttempt = """
        local count = redis.call('INCR', KEYS[1])
        if count == 1 then redis.call('PEXPIRE', KEYS[1], 60000) end
        if count > 5 then return redis.call('PTTL', KEYS[1]) end
        return -1
        """;

    public async Task<TimeSpan?> AttemptAsync(string address, CancellationToken cancellationToken)
    {
        RedisKey key = $"{options.Value.InstanceName}newsletter-attempts:{address}";
        var wait = (long)await redis.GetDatabase().ScriptEvaluateAsync(CountAttempt, [key])
            .WaitAsync(cancellationToken);
        return wait < 0 ? null : TimeSpan.FromMilliseconds(wait);
    }
}
