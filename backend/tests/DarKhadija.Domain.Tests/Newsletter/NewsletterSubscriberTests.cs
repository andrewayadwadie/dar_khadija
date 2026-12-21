using DarKhadija.Domain.Newsletter;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Newsletter;

public sealed class NewsletterSubscriberTests
{
    private static readonly DateTime Now = new(2026, 12, 15, 8, 30, 0, DateTimeKind.Utc);

    [Theory]
    [InlineData("012 3456 7890")]
    [InlineData("+20 1234567890")]
    [InlineData("٠١٢٣٤٥٦٧٨٩٠")]
    [InlineData("0020 1234567890")]
    public void Signup_records_an_Egyptian_mobile_in_E164_form_with_its_consent(string input)
    {
        var subscriber = NewsletterSubscriber.Join(input, Language.En, Now).Value;
        Assert.Equal("+201234567890", subscriber.Phone.Value);
        Assert.Equal(Language.En, subscriber.Locale);
        Assert.Equal(Now, subscriber.ConsentedAt);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("+447911123456")]
    [InlineData("+20223456789")]
    [InlineData("0223456789")]
    [InlineData("+2011123")]
    [InlineData("+201334567890")]
    public void Anything_other_than_an_Egyptian_mobile_is_invalid(string? input) =>
        Assert.Equal("PHONE_INVALID", NewsletterSubscriber.Join(input, Language.Ar, Now).Error.Code);
}
