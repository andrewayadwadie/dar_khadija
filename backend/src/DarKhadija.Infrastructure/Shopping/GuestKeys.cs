using DarKhadija.Domain.Shopping;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Shopping;

/// <summary>Where a guest's lists are in Redis, and for how long.</summary>
internal static class GuestKeys
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromDays(30);

    public static long LifetimeMs => (long)Lifetime.TotalMilliseconds;

    public static RedisKey Cart(RedisCacheOptions options, ShopperId shopper) => $"{options.InstanceName}guest:{shopper.Value}:cart";

    public static RedisKey Favorites(RedisCacheOptions options, ShopperId shopper) => $"{options.InstanceName}guest:{shopper.Value}:fav";

    public static long ToUnixMs(DateTime utc) => new DateTimeOffset(utc, TimeSpan.Zero).ToUnixTimeMilliseconds();
}
