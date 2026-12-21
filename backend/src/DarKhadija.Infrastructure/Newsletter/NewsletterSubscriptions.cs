using DarKhadija.Application.Storefront.Newsletter;
using DarKhadija.Domain.Newsletter;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Newsletter;

internal sealed class NewsletterSubscriptions(AppDbContext db) : INewsletterSubscriptions
{
    public async Task AddIfMissingAsync(NewsletterSubscriber subscriber, CancellationToken cancellationToken)
    {
        var phone = subscriber.Phone.Value;
        var locale = subscriber.Locale == Language.En ? "en" : "ar";

        // The update range lock serializes joins for the same number. A duplicate-key exception
        // could contain the number itself, so skip duplicates in SQL before they can reach the logs.
        await db.Database.ExecuteSqlAsync($"""
            INSERT INTO NewsletterSubscribers (Phone, Locale, ConsentedAt)
            SELECT {phone}, {locale}, {subscriber.ConsentedAt}
            WHERE NOT EXISTS (
                SELECT 1 FROM NewsletterSubscribers WITH (UPDLOCK, HOLDLOCK) WHERE Phone = {phone})
            """, cancellationToken);
    }
}
