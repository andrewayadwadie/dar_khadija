using System.Security.Cryptography;
using System.Text;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Auth;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Customers;

/// <summary>
/// Names of what 010 keeps in Redis. Tokens, phones and addresses stand in them only as hashes with the key of the
/// codes: a phone or an address could be guessed back from a plain hash.
/// </summary>
internal sealed class CustomerKeys(AuthKeys keys, IOptions<RedisCacheOptions> options)
{
    public RedisKey SentByShop => Name("otp:sent-all");

    public RedisKey Challenge(string id) => Name($"otp:{Hash("challenge", id)}");

    public RedisKey Cooldown(PhoneNumber phone) => Name($"otp:cooldown:{Hash("phone", phone.Value)}");

    public RedisKey SentTo(PhoneNumber phone) => Name($"otp:sent:{Hash("phone", phone.Value)}");

    public RedisKey SentFrom(string address) => Name($"otp:sent-ip:{Hash("address", address)}");

    public RedisKey Registration(string token) => Name($"register:{Hash("registration", token)}");

    /// <summary>Six digits are guessed in a moment, so without the key a stolen copy of Redis would tell every code.</summary>
    public string HashCode(string challengeId, string code) => Hash("code", $"{challengeId}:{code}");

    private string Hash(string kind, string value) =>
        Convert.ToHexString(HMACSHA256.HashData(keys.Otp, Encoding.UTF8.GetBytes($"{kind}:{value}")));

    private RedisKey Name(string name) => $"{options.Value.InstanceName}{name}";
}
