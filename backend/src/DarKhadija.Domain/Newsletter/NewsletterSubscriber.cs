using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Newsletter;

/// <summary>An Egyptian mobile number that opted into WhatsApp news.</summary>
public sealed class NewsletterSubscriber : Entity<int>
{
    private NewsletterSubscriber()
    {
    }

    public PhoneNumber Phone { get; private set; } = null!;

    public Language Locale { get; private set; }

    public DateTime ConsentedAt { get; private set; }

    public static Result<NewsletterSubscriber> Join(string? input, Language locale, DateTime now)
    {
        var phone = PhoneNumber.Create(input);
        if (phone.IsFailure || !phone.Value.IsEgyptianMobile)
        {
            return new Error("PHONE_INVALID", "An Egyptian mobile number is required.", ErrorType.Validation);
        }

        return new NewsletterSubscriber { Phone = phone.Value, Locale = locale, ConsentedAt = now };
    }
}
