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

/// <summary>Token → "end|phone". The clock decides when it ends; the lifetime in Redis only cleans up.</summary>
internal sealed class RegistrationStore(IConnectionMultiplexer redis, CustomerKeys keys, IClock clock) : IRegistrationStore
{
    public async Task<string> IssueAsync(PhoneNumber phone, CancellationToken cancellationToken)
    {
        var token = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        var value = string.Create(CultureInfo.InvariantCulture, $"{clock.UnixMs(OtpPolicy.RegistrationLifetime)}|{phone.Value}");
        await redis.GetDatabase().StringSetAsync(keys.Registration(token), value, OtpPolicy.RegistrationLifetime)
            .WaitAsync(cancellationToken);
        return token;
    }

    public async Task<Result<PhoneNumber>> TakeAsync(string token, CancellationToken cancellationToken)
    {
        string? value = await redis.GetDatabase().StringGetDeleteAsync(keys.Registration(token)).WaitAsync(cancellationToken);
        return value?.Split('|') is [var end, var phone] && long.Parse(end, CultureInfo.InvariantCulture) > clock.UnixMs()
            ? PhoneNumber.Create(phone)
            : CustomerErrors.RegistrationExpired;
    }
}
