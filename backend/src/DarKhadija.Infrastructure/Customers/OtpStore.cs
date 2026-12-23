using System.Globalization;
using System.Security.Cryptography;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using Microsoft.AspNetCore.WebUtilities;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Customers;

/// <summary>
/// One hash per code. The clock decides when it ends; the lifetime in Redis only cleans up. While Redis is down its
/// exceptions become SERVICE_UNAVAILABLE.
/// </summary>
internal sealed class OtpStore(IConnectionMultiplexer redis, CustomerKeys keys, OtpSettings settings, IClock clock) : IOtpStore
{
    private const string Expired = "expired";

    private const string Right = "right";

    private const string Issue = """
        redis.call('HSET', KEYS[1], 'code', ARGV[1], 'phone', ARGV[2], 'purpose', ARGV[3], 'customer', ARGV[4], 'until', ARGV[5], 'tries', 0)
        redis.call('PEXPIRE', KEYS[1], ARGV[6])
        """;

    // Compares keyed hashes, so the time it takes tells nothing about the code. One script, so that of two checks at
    // once only one can use the code up and no try goes uncounted.
    private const string Check = """
        local held = redis.call('HMGET', KEYS[1], 'code', 'phone', 'purpose', 'customer', 'until')
        if not held[1] or held[3] ~= ARGV[2] or held[4] ~= ARGV[3] or tonumber(held[5]) <= tonumber(ARGV[4]) then
          return {'expired', ''}
        end
        if held[1] == ARGV[1] then
          redis.call('DEL', KEYS[1])
          return {'right', held[2]}
        end
        local tries = redis.call('HINCRBY', KEYS[1], 'tries', 1)
        if tries >= tonumber(ARGV[5]) then redis.call('DEL', KEYS[1]) end
        return {'wrong', tostring(tries)}
        """;

    public async Task<IssuedOtp> IssueAsync(OtpChallenge challenge, CancellationToken cancellationToken)
    {
        var id = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        var code = settings.FixedCode
            ?? RandomNumberGenerator.GetInt32(1_000_000).ToString("D6", CultureInfo.InvariantCulture);
        await redis.GetDatabase().ScriptEvaluateAsync(
            Issue,
            [keys.Challenge(id)],
            [
                keys.HashCode(id, code),
                challenge.Phone.Value,
                (int)challenge.Purpose,
                Name(challenge.CustomerId),
                clock.UnixMs(OtpPolicy.CodeLifetime),
                (long)OtpPolicy.CodeLifetime.TotalMilliseconds,
            ]).WaitAsync(cancellationToken);
        return new IssuedOtp(id, code);
    }

    public async Task<Result<PhoneNumber>> CheckAsync(
        string challengeId, string code, OtpPurpose purpose, int? customerId, CancellationToken cancellationToken)
    {
        var answer = (string[])(await redis.GetDatabase().ScriptEvaluateAsync(
            Check,
            [keys.Challenge(challengeId)],
            [keys.HashCode(challengeId, code), (int)purpose, Name(customerId), clock.UnixMs(), OtpPolicy.MaxTries])
            .WaitAsync(cancellationToken))!;
        return answer[0] switch
        {
            Expired => CustomerErrors.OtpExpired,
            Right => PhoneNumber.Create(answer[1]),
            _ => AfterWrongTry(int.Parse(answer[1], CultureInfo.InvariantCulture)),
        };
    }

    private static Error AfterWrongTry(int wrongTries) =>
        OtpPolicy.TriesLeft(wrongTries) > 0 ? CustomerErrors.OtpInvalid(wrongTries) : CustomerErrors.OtpLocked;

    private static string Name(int? customerId) => customerId?.ToString(CultureInfo.InvariantCulture) ?? "";
}

internal static class ClockTimes
{
    /// <summary>Now, or some time from now, as milliseconds that a script can compare.</summary>
    public static long UnixMs(this IClock clock, TimeSpan fromNow = default) =>
        new DateTimeOffset(clock.UtcNow + fromNow).ToUnixTimeMilliseconds();
}
