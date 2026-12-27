using System.Globalization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Customers;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.BackInStock;

/// <summary>Guest → "end|phone". The clock decides when it ends; the lifetime in Redis only cleans up.</summary>
internal sealed class ProvenPhones(IConnectionMultiplexer redis, CustomerKeys keys, IClock clock) : IProvenPhones
{
    public async Task<PhoneNumber?> FindAsync(ShopperId guest, CancellationToken cancellationToken)
    {
        string? value = await redis.GetDatabase().StringGetAsync(keys.ProvenPhone(guest)).WaitAsync(cancellationToken);
        return value?.Split('|') is [var end, var phone] && long.Parse(end, CultureInfo.InvariantCulture) > clock.UnixMs()
            ? PhoneNumber.Create(phone).Value
            : null;
    }

    public Task KeepAsync(ShopperId guest, PhoneNumber phone, CancellationToken cancellationToken)
    {
        var value = string.Create(CultureInfo.InvariantCulture, $"{clock.UnixMs(OtpPolicy.ProvenPhoneLifetime)}|{phone.Value}");
        return redis.GetDatabase().StringSetAsync(keys.ProvenPhone(guest), value, OtpPolicy.ProvenPhoneLifetime).WaitAsync(cancellationToken);
    }
}
