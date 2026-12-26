using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Customers;
using DarKhadija.Infrastructure.Shopping;

namespace DarKhadija.Infrastructure.Contact;

internal sealed class ContactLimits(WindowCounters counters, CustomerKeys keys, ContactSettings settings) : IContactLimits
{
    private static readonly TimeSpan Hour = TimeSpan.FromHours(1);

    public Task<TimeSpan?> CountAsync(ShopperId shopper, PhoneNumber phone, string address, CancellationToken cancellationToken) =>
        counters.CountAsync(
            [
                new WindowCounter(keys.ContactSendsOf(shopper), settings.SendsPerVisitorPerHour, Hour),
                new WindowCounter(keys.ContactSendsWith(phone), settings.SendsPerPhonePerHour, Hour),
                new WindowCounter(keys.ContactSendsFrom(address), settings.SendsPerAddressPerHour, Hour),
            ],
            cancellationToken);

    public Task<TimeSpan?> CountUncheckedAsync(ShopperId shopper, string address, CancellationToken cancellationToken) =>
        counters.CountAsync(
            [
                new WindowCounter(keys.ContactUncheckedOf(shopper), settings.UncheckedPerVisitorPerHour, Hour),
                new WindowCounter(keys.ContactUncheckedFrom(address), settings.UncheckedPerAddressPerHour, Hour),
            ],
            cancellationToken);
}
