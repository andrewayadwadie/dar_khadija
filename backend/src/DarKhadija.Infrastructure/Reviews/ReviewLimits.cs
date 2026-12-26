using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;
using DarKhadija.Infrastructure.Customers;
using DarKhadija.Infrastructure.Shopping;

namespace DarKhadija.Infrastructure.Reviews;

internal sealed class ReviewLimits(WindowCounters counters, CustomerKeys keys, ReviewSettings settings) : IReviewLimits
{
    private static readonly TimeSpan Hour = TimeSpan.FromHours(1);

    private static readonly TimeSpan Day = TimeSpan.FromDays(1);

    public Task<TimeSpan?> CountAsync(ShopperId shopper, string address, CancellationToken cancellationToken) => counters.CountAsync(
        [
            shopper.CustomerId is null
                ? new WindowCounter(keys.ReviewSendsOf(shopper), settings.SendsPerGuestPerHour, Hour)
                : new WindowCounter(keys.ReviewSendsOf(shopper), settings.SendsPerCustomerPerDay, Day),
            new WindowCounter(keys.ReviewSendsFrom(address), settings.SendsPerAddressPerHour, Hour),
        ],
        cancellationToken);
}
