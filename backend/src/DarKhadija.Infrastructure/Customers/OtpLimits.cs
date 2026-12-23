using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using Microsoft.Extensions.Logging;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Customers;

/// <summary>
/// A cooldown per phone and three counters of one hour: per phone, per address and for the whole shop. The clock
/// decides when they end; the lifetime in Redis only cleans up.
/// </summary>
internal sealed partial class OtpLimits(
    IConnectionMultiplexer redis, CustomerKeys keys, OtpSettings settings, IClock clock, ILogger<OtpLimits> logger) : IOtpLimits
{
    private const int Counted = 0;

    private const int CoolingDown = 1;

    private const int ShopIsFull = 4;

    // Answers {0, sends of the shop} or {which limit, how long to wait}. Nothing is written before all four agree.
    private const string CountSend = """
        local now = tonumber(ARGV[1])
        local free = tonumber(redis.call('GET', KEYS[1]) or 0)
        if free > now then return {1, free - now} end
        local counts, ends = {}, {}
        for index = 1, 3 do
          local held = redis.call('HMGET', KEYS[index + 1], 'count', 'until')
          local open = held[1] and tonumber(held[2]) > now
          counts[index] = open and tonumber(held[1]) or 0
          ends[index] = open and tonumber(held[2]) or now + tonumber(ARGV[3])
          if counts[index] >= tonumber(ARGV[index + 3]) then return {index + 1, ends[index] - now} end
        end
        redis.call('SET', KEYS[1], now + tonumber(ARGV[2]), 'PX', ARGV[2])
        for index = 1, 3 do
          redis.call('HSET', KEYS[index + 1], 'count', counts[index] + 1, 'until', ends[index])
          redis.call('PEXPIRE', KEYS[index + 1], ARGV[3])
        end
        return {0, counts[3] + 1}
        """;

    private const string GiveBack = """
        redis.call('DEL', KEYS[1])
        if tonumber(redis.call('HGET', KEYS[2], 'count') or 0) > 0 then redis.call('HINCRBY', KEYS[2], 'count', -1) end
        """;

    public async Task<Result<Unit>> CountSendAsync(
        PhoneNumber phone, string address, bool forCustomer, CancellationToken cancellationToken)
    {
        var answer = (long[])(await redis.GetDatabase().ScriptEvaluateAsync(
            CountSend,
            [keys.Cooldown(phone), keys.SentTo(phone), keys.SentFrom(address), keys.SentByShop],
            [
                clock.UnixMs(),
                (long)OtpPolicy.ResendAfter.TotalMilliseconds,
                (long)OtpPolicy.SendWindow.TotalMilliseconds,
                settings.SendsPerPhone,
                settings.SendsPerAddress,
                OtpPolicy.ShopLimit(settings.SendsPerShop, forCustomer),
            ]).WaitAsync(cancellationToken))!;
        switch (answer[0])
        {
            case Counted:
                Warn(answer[1]);
                return new Unit();
            case CoolingDown:
                return CustomerErrors.OtpCooldown(TimeSpan.FromMilliseconds(answer[1]));
            case ShopIsFull:
                return CustomerErrors.OtpBusy;
            default:
                return CustomerErrors.OtpRateLimited(TimeSpan.FromMilliseconds(answer[1]));
        }
    }

    public Task GiveBackAsync(PhoneNumber phone, CancellationToken cancellationToken) => redis.GetDatabase()
        .ScriptEvaluateAsync(GiveBack, [keys.Cooldown(phone), keys.SentTo(phone)]).WaitAsync(cancellationToken);

    /// <summary>The count passes each number once an hour, so each is logged once an hour.</summary>
    private void Warn(long sends)
    {
        if (sends == OtpPolicy.ShopLimit(settings.SendsPerShop, forCustomer: false))
        {
            LogOnlyCustomers(logger, sends, settings.SendsPerShop);
        }

        if (sends == settings.SendsPerShop)
        {
            LogNobody(logger, sends);
        }
    }

    [LoggerMessage(LogLevel.Error,
        "{Sends} of {Cap} sign-in codes were sent within the hour: until it ends only existing customers get one. See Otp:SendsPerHour")]
    private static partial void LogOnlyCustomers(ILogger logger, long sends, int cap);

    [LoggerMessage(LogLevel.Error,
        "All {Sends} sign-in codes of the hour were sent: until it ends nobody gets one. See Otp:SendsPerHour")]
    private static partial void LogNobody(ILogger logger, long sends);
}
