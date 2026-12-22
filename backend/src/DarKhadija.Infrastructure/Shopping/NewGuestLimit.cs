using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Shopping;

internal sealed class NewGuestLimit(
    IConnectionMultiplexer redis, IOptions<RedisCacheOptions> options, IConfiguration configuration) : INewGuestLimit
{
    /// <summary>Raised only for browser tests, where every shopper has one address.</summary>
    private const string Setting = "Shopping:NewGuestsPer10Minutes";

    /// <summary>Generous, because everyone on one mobile network may share an address.</summary>
    private const int Usual = 100;

    private static readonly TimeSpan Window = TimeSpan.FromMinutes(10);

    // A guest with something stored is not new. Refusals do not extend the window.
    private const string CountAttempt = """
        if #KEYS > 1 and redis.call('EXISTS', KEYS[2], KEYS[3]) > 0 then return -1 end
        local count = redis.call('INCR', KEYS[1])
        if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
        if count > tonumber(ARGV[1]) then return redis.call('PTTL', KEYS[1]) end
        return -1
        """;

    public async Task<TimeSpan?> AttemptAsync(string address, ShopperId? shopper, CancellationToken cancellationToken)
    {
        RedisKey counter = $"{options.Value.InstanceName}new-guests:{address}";
        RedisKey[] keys = shopper is null
            ? [counter]
            : [counter, GuestKeys.Cart(options.Value, shopper), GuestKeys.Favorites(options.Value, shopper)];
        var wait = (long)await redis.GetDatabase().ScriptEvaluateAsync(
            CountAttempt, keys, [configuration.GetValue(Setting, Usual), (long)Window.TotalMilliseconds])
            .WaitAsync(cancellationToken);
        return wait < 0 ? null : TimeSpan.FromMilliseconds(wait);
    }
}
