using System.Security.Cryptography;
using System.Text;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Auth;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Customers;

/// <summary>
/// Names of what 010 and 016 keep in Redis, and of the counters of 012, 013 and 014. Tokens, phones, addresses and guests stand in them
/// only as hashes with the key of the codes: a phone or an address could be guessed back from a plain hash.
/// </summary>
internal sealed class CustomerKeys(AuthKeys keys, IOptions<RedisCacheOptions> options)
{
    public RedisKey SentByShop => Name("otp:sent-all");

    public RedisKey Challenge(string id) => Name($"otp:{Hash("challenge", id)}");

    public RedisKey Cooldown(PhoneNumber phone) => Name($"otp:cooldown:{Hash("phone", phone.Value)}");

    public RedisKey SentTo(PhoneNumber phone) => Name($"otp:sent:{Hash("phone", phone.Value)}");

    public RedisKey SentFrom(string address) => Name($"otp:sent-ip:{Hash("address", address)}");

    public RedisKey Registration(string token) => Name($"register:{Hash("registration", token)}");

    public RedisKey ProvenPhone(ShopperId guest) => Name($"proven-phone:{Hash(guest)}");

    public RedisKey CouponTriesOf(ShopperId shopper) => Name($"coupon-tries:{Hash(shopper)}");

    public RedisKey CouponTriesFrom(string address) => Name($"coupon-tries-ip:{Hash("address", address)}");

    public RedisKey ReviewSendsOf(ShopperId shopper) => Name($"review-sends:{Hash(shopper)}");

    public RedisKey ReviewSendsFrom(string address) => Name($"review-sends-ip:{Hash("address", address)}");

    public RedisKey ContactSendsOf(ShopperId shopper) => Name($"contact-sends:{Hash(shopper)}");

    public RedisKey ContactSendsWith(PhoneNumber phone) => Name($"contact-sends-phone:{Hash("phone", phone.Value)}");

    public RedisKey ContactSendsFrom(string address) => Name($"contact-sends-ip:{Hash("address", address)}");

    public RedisKey ContactUncheckedOf(ShopperId shopper) => Name($"contact-unchecked:{Hash(shopper)}");

    public RedisKey ContactUncheckedFrom(string address) => Name($"contact-unchecked-ip:{Hash("address", address)}");

    /// <summary>Six digits are guessed in a moment, so without the key a stolen copy of Redis would tell every code.</summary>
    public string HashCode(string challengeId, string code) => Hash("code", $"{challengeId}:{code}");

    private string Hash(ShopperId shopper) =>
        Hash("shopper", shopper.CustomerId is { } id ? $"customer:{id}" : $"guest:{shopper.Value}");

    private string Hash(string kind, string value) =>
        Convert.ToHexString(HMACSHA256.HashData(keys.Otp, Encoding.UTF8.GetBytes($"{kind}:{value}")));

    private RedisKey Name(string name) => $"{options.Value.InstanceName}{name}";
}
