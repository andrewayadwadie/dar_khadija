using DarKhadija.Domain.Newsletter;

namespace DarKhadija.Application.Storefront.Newsletter;

public interface INewsletterSubscriptions
{
    /// <summary>Records the first consent only, including when signups arrive concurrently.</summary>
    Task AddIfMissingAsync(NewsletterSubscriber subscriber, CancellationToken cancellationToken);
}

public interface INewsletterRateLimit
{
    /// <summary>Counts one attempt and returns how long the caller must wait when over the limit.</summary>
    Task<TimeSpan?> AttemptAsync(string address, CancellationToken cancellationToken);
}
