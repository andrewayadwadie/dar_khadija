using System.Net;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Contact;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Tests.Contact;

/// <summary>T005: the email the brand gets about a message (014, FR-012). Its words are in docs/design/014/README.md.</summary>
public sealed class ContactEmailTests
{
    private const string NotChecked = "لم يكتمل التحقق من المرسِلة، فقد تكون رسالة آلية.";

    private static readonly EmailAddress Brand = EmailAddress.Create("brand@example.com").Value;

    private static EmailMessage Written(
        string name = "منى المصري", string message = "هل يتوفر المقاس الكبير؟", string? orderNumber = "DK-261223-4821",
        ContactMessageType type = ContactMessageType.OrderIssue, Language locale = Language.Ar, bool isChecked = true,
        DateTime? sentAt = null)
    {
        var sent = ContactMessage.Send(
            Guid.NewGuid(), null, ContactText.Create(name, message, orderNumber).Value, PhoneNumber.Create("01012345678").Value,
            type, locale, isChecked, hasBrandEmail: true, sentAt ?? new DateTime(2026, 12, 26, 10, 5, 0, DateTimeKind.Utc));
        typeof(Entity<int>).GetProperty(nameof(sent.Id))!.SetValue(sent, 42);
        return ContactEmail.Write(sent, Brand, new DashboardAddress("https://dashboard.example.com"));
    }

    private static void AssertInBoth(EmailMessage email, string text)
    {
        Assert.Contains(text, WebUtility.HtmlDecode(email.Html), StringComparison.Ordinal);
        Assert.Contains(text, email.Text, StringComparison.Ordinal);
    }

    private static void AssertInNeither(EmailMessage email, string text)
    {
        Assert.DoesNotContain(text, WebUtility.HtmlDecode(email.Html), StringComparison.Ordinal);
        Assert.DoesNotContain(text, email.Text, StringComparison.Ordinal);
    }

    [Fact]
    public void It_goes_to_the_brand_and_names_topic_and_shopper_in_the_subject()
    {
        var email = Written();

        Assert.Equal((Brand, "رسالة جديدة من الموقع: مشكلة في طلب، منى المصري"), (email.To, email.Subject));
        Assert.Equal("contact-message-42", email.Key);
        Assert.Equal(email.Key, Written(message: "نفس الرسالة مرة أخرى").Key); // A second try of one message is recognisable.
    }

    [Theory]
    [InlineData(ContactMessageType.Inquiry, "استفسار")]
    [InlineData(ContactMessageType.Complaint, "شكوى")]
    [InlineData(ContactMessageType.OrderIssue, "مشكلة في طلب")]
    [InlineData(ContactMessageType.Other, "موضوع آخر")]
    public void Every_topic_has_its_words(ContactMessageType type, string topic)
    {
        var email = Written(type: type);

        Assert.Contains(topic, email.Subject, StringComparison.Ordinal);
        AssertInBoth(email, topic);
    }

    [Fact]
    public void It_is_arabic_from_right_to_left_with_a_row_for_everything()
    {
        var email = Written();

        Assert.Contains("""<html lang="ar" dir="rtl">""", email.Html, StringComparison.Ordinal);
        Assert.All(
            (string[])["رسالة جديدة من الموقع", "الاسم", "منى المصري", "الهاتف", "الموضوع", "رقم الطلب", "لغة الصفحة", "العربية",
                "وقت الإرسال (بتوقيت القاهرة)", "هل يتوفر المقاس الكبير؟", "الرد على هذا البريد لا يصل إليها."],
            text => AssertInBoth(email, text));
        Assert.Contains("""<span dir="ltr">+201012345678</span>""", email.Html, StringComparison.Ordinal);
        Assert.Contains("""<span dir="ltr">DK-261223-4821</span>""", email.Html, StringComparison.Ordinal);

        // In plain text only a mark keeps the plus in front of the number.
        Assert.Contains("الهاتف: \u200E+201012345678\n", email.Text, StringComparison.Ordinal);
    }

    [Fact]
    public void Without_an_order_number_it_has_no_row_for_one() => AssertInNeither(Written(orderNumber: null), "رقم الطلب");

    [Fact]
    public void It_says_when_the_check_could_not_run()
    {
        AssertInBoth(Written(isChecked: false), NotChecked);
        AssertInNeither(Written(), NotChecked);
    }

    [Theory]
    [InlineData("2026-12-26T21:30:00Z", "٢٦ ديسمبر ٢٠٢٦، ١١:٣٠ م")] // Winter: two hours ahead.
    [InlineData("2026-07-09T21:05:00Z", "١٠ يوليو ٢٠٢٦، ١٢:٠٥ ص")] // Summer: three, so it is the next day.
    [InlineData("2026-03-01T10:00:00Z", "١ مارس ٢٠٢٦، ١٢:٠٠ م")]
    public void The_time_is_the_one_in_cairo(string utc, string shown) => AssertInBoth(
        Written(sentAt: DateTimeOffset.Parse(utc, System.Globalization.CultureInfo.InvariantCulture).UtcDateTime), shown);

    [Theory]
    [InlineData(Language.Ar, "مرحباً، معكِ دار خديجة بخصوص رسالتكِ إلينا.", "العربية")]
    [InlineData(Language.En, "Hello, this is Dar Khadija about the message you sent us.", "الإنجليزية")]
    public void The_reply_greets_her_in_her_language_and_names_nobody(Language locale, string greeting, string language)
    {
        var email = Written(name: "Zeinab Shaker", locale: locale);

        var link = $"https://wa.me/201012345678?text={Uri.EscapeDataString(greeting)}";
        AssertInBoth(email, link);
        Assert.DoesNotContain("Zeinab", link, StringComparison.Ordinal);
        Assert.Equal(1, email.Html.Split("https://wa.me/").Length - 1);
        AssertInBoth(email, $"{language}");
    }

    [Fact]
    public void It_opens_the_message_in_the_dashboard()
    {
        var email = Written();

        Assert.Contains("""href="https://dashboard.example.com/ar/messages/42" """.TrimEnd(), email.Html, StringComparison.Ordinal);
        AssertInBoth(email, "https://dashboard.example.com/ar/messages/42");
        AssertInBoth(email, "افتحي الرسالة في لوحة التحكم");
        AssertInBoth(email, "الرد على واتساب");
    }

    [Fact]
    public void Everything_she_typed_is_text()
    {
        const string html = """<img src=x onerror="alert('1')"> & more""";
        var email = Written(name: html, message: $"{html} in the message", orderNumber: """<b title="1">'x'</b>""");

        Assert.DoesNotContain("<img", email.Html, StringComparison.Ordinal);
        Assert.DoesNotContain("<b title", email.Html, StringComparison.Ordinal);
        Assert.DoesNotContain("onerror=\"", email.Html, StringComparison.Ordinal);
        Assert.DoesNotContain("alert('", email.Html, StringComparison.Ordinal);
        Assert.Contains("&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt; &amp; more", email.Html, StringComparison.Ordinal);
        Assert.Contains($"{html} in the message", email.Text, StringComparison.Ordinal);
        Assert.EndsWith(html, email.Subject, StringComparison.Ordinal); // A subject is never HTML.
    }

    [Fact]
    public void Her_lines_stay_lines()
    {
        var email = Written(message: "First line\r\n\r\n<second> line");

        Assert.Contains("First line<br><br>&lt;second&gt; line", email.Html, StringComparison.Ordinal);
        Assert.Contains("First line\n\n<second> line", email.Text, StringComparison.Ordinal);
    }

    [Fact]
    public void It_loads_nothing_from_anywhere() => Assert.All(
        (string[])["<img", "<link", "<script", "url(", "src="],
        text => Assert.DoesNotContain(text, Written().Html, StringComparison.OrdinalIgnoreCase));
}
