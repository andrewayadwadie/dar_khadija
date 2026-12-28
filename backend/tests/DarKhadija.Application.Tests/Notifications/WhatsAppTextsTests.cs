using System.Net;
using System.Text.RegularExpressions;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Tests.Notifications;

/// <summary>T004 (016): every WhatsApp text, word for word as docs/design/016/README.md has it for the Owner and for Meta.</summary>
public sealed partial class WhatsAppTextsTests
{
    private const string Number = "DK-261227-4821";

    private static readonly Lazy<string> Approved = new(() =>
    {
        for (var folder = new DirectoryInfo(AppContext.BaseDirectory); folder is not null; folder = folder.Parent)
        {
            var file = Path.Combine(folder.FullName, "docs", "design", "016", "README.md");
            if (File.Exists(file))
            {
                return File.ReadAllText(file);
            }
        }

        throw new FileNotFoundException("docs/design/016/README.md is not above the tests.");
    });

    public static TheoryData<string> Names => [.. WhatsAppTexts.All.Select(template => template.Name)];

    private static WhatsAppTemplate Find(string name) => WhatsAppTexts.All.Single(template => template.Name == name);

    private static string TextOf(WhatsAppTemplate template, Language language) => language == Language.En ? template.TextEn : template.TextAr;

    [Fact]
    public void There_is_one_for_every_message() => Assert.Equal(
        [
            "dk_order_placed", "dk_order_placed_coupon", "dk_order_confirmed", "dk_order_shipped", "dk_order_delivered",
            "dk_order_cancelled", "dk_back_in_stock",
        ],
        WhatsAppTexts.All.Select(template => template.Name));

    [Theory]
    [MemberData(nameof(Names))]
    public void Its_words_are_the_approved_ones(string name)
    {
        var template = Find(name);
        var row = Assert.Single(Approved.Value.Split('\n'), line => line.StartsWith($"| `{name}` |", StringComparison.Ordinal))
            .Split('|', StringSplitOptions.TrimEntries);

        Assert.Equal((row[3], row[4]), (template.TextAr, template.TextEn));
        Assert.Equal(row[2].Split('·').Length, template.Values);
    }

    [Theory]
    [MemberData(nameof(Names))]
    public void Both_languages_have_a_place_for_every_value_and_no_more(string name)
    {
        var template = Find(name);
        foreach (var language in Enum.GetValues<Language>())
        {
            var text = TextOf(template, language);
            Assert.Equal(
                Enumerable.Range(1, template.Values).Select(place => $"{{{{{place}}}}}"),
                Place().Matches(text).Select(match => match.Value));
            Assert.False(text.StartsWith('{') || text.EndsWith('}')); // Meta refuses such a text.
            Assert.DoesNotContain('!', text);
        }
    }

    [Fact]
    public void Closing_line_and_buttons_are_the_approved_ones_and_not_too_long()
    {
        Assert.Contains($"| {WhatsAppTexts.ClosingAr} | {WhatsAppTexts.ClosingEn} |", Approved.Value, StringComparison.Ordinal);
        Assert.InRange(WhatsAppTexts.ClosingAr.Length, 1, 60);
        Assert.InRange(WhatsAppTexts.ClosingEn.Length, 1, 60);
        Assert.All(WhatsAppTexts.All, template => Assert.Contains(
            $"\"{template.ButtonAr}\" / \"{template.ButtonEn}\"", Approved.Value, StringComparison.Ordinal));
        Assert.All(WhatsAppTexts.All, template => Assert.InRange(template.ButtonEn.Length, 1, 25));
    }

    [Fact]
    public void Only_the_alert_is_marketing() => Assert.All(
        WhatsAppTexts.All, template => Assert.Equal(template.Name == "dk_back_in_stock", template.Category == TemplateCategory.Marketing));

    [Theory]
    [InlineData(Language.Ar, "وصلنا طلبكِ رقم DK-261227-4821 في دار خديجة. المبلغ المطلوب نقداً عند الاستلام ١٬٢٥٠ ج.م. سنخبركِ هنا حين نؤكده.")]
    [InlineData(Language.En, "We received your order DK-261227-4821 at Dar Khadija. Amount to pay in cash on delivery: 1,250 EGP. We’ll message you here when we confirm it.")]
    public void A_placed_order_names_its_number_and_the_amount(Language language, string text)
    {
        var message = WhatsAppTexts.ForOrder(OrderNotificationType.Placed, Number, 1250, 0, language);

        Assert.Equal(("dk_order_placed", text), (message.Template.Name, message.Text));
        Assert.Equal((Number, $"/account/orders/{Number}"), (message.ButtonValue, message.ButtonPath));
    }

    [Theory]
    [InlineData(Language.Ar, "وصلنا طلبكِ رقم DK-261227-4821 في دار خديجة. المبلغ المطلوب نقداً عند الاستلام ١٬١٠٠ ج.م، بعد خصم ١٥٠ ج.م بالكوبون. سنخبركِ هنا حين نؤكده.")]
    [InlineData(Language.En, "We received your order DK-261227-4821 at Dar Khadija. Amount to pay in cash on delivery: 1,100 EGP, after 150 EGP off with your coupon. We’ll message you here when we confirm it.")]
    public void With_a_coupon_it_names_the_discount_too(Language language, string text)
    {
        var message = WhatsAppTexts.ForOrder(OrderNotificationType.Placed, Number, 1100, 150, language);

        Assert.Equal(("dk_order_placed_coupon", text), (message.Template.Name, message.Text));
    }

    [Theory]
    [InlineData(OrderNotificationType.Confirmed, "dk_order_confirmed")]
    [InlineData(OrderNotificationType.Shipped, "dk_order_shipped")]
    [InlineData(OrderNotificationType.Delivered, "dk_order_delivered")]
    [InlineData(OrderNotificationType.Cancelled, "dk_order_cancelled")]
    public void Every_other_step_names_only_the_number(OrderNotificationType type, string name)
    {
        foreach (var language in Enum.GetValues<Language>())
        {
            var message = WhatsAppTexts.ForOrder(type, Number, 1100, 150, language);

            Assert.Equal(name, message.Template.Name);
            Assert.Equal([Number], message.Values);
            Assert.Contains(Number, message.Text, StringComparison.Ordinal);
            Assert.DoesNotContain("{{", message.Text, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void An_alert_names_the_product_and_opens_it_with_colour_and_size_chosen()
    {
        var message = WhatsAppTexts.BackInStock("Satin evening dress", "Black, M", "satin-evening-dress?color=black&size=m", Language.En);

        Assert.StartsWith(
            "The item you waited for is back at Dar Khadija: Satin evening dress. Colour and size: Black, M.", message.Text, StringComparison.Ordinal);
        Assert.Equal("/p/satin-evening-dress?color=black&size=m", message.ButtonPath);
    }

    /// <summary>WhatsApp refuses a message with an empty value.</summary>
    [Theory]
    [InlineData("أسود", "M", Language.Ar, "أسود، M")]
    [InlineData("Black", "38/40", Language.En, "Black, 38/40")]
    [InlineData("Black", null, Language.En, "Black")]
    [InlineData(null, "M", Language.Ar, "M")]
    [InlineData(null, null, Language.Ar, "مقاس واحد")]
    [InlineData(null, null, Language.En, "One size")]
    public void An_alert_names_the_choice_as_the_page_does(string? color, string? size, Language language, string expected) =>
        Assert.Equal(expected, WhatsAppTexts.Choice(color, size, language));

    [Theory]
    [InlineData(1295, Language.Ar, "١٬٢٩٥ ج.م")]
    [InlineData(1295, Language.En, "1,295 EGP")]
    [InlineData(99.5, Language.Ar, "٩٩٫٥٠ ج.م")]
    [InlineData(99.5, Language.En, "99.50 EGP")]
    [InlineData(1234567.89, Language.Ar, "١٬٢٣٤٬٥٦٧٫٨٩ ج.م")]
    [InlineData(0, Language.Ar, "٠ ج.م")]
    [InlineData(0, Language.En, "0 EGP")]
    public void Amounts_look_as_in_the_shop(decimal amount, Language language, string text) => // frontend/packages/i18n/src/formatters.test.ts
        Assert.Equal(text, ShopMoney.Write(amount, language));

    [Fact]
    public void A_message_does_not_print_what_it_says() => Assert.Equal(
        "WhatsAppMessage dk_order_placed", WhatsAppTexts.ForOrder(OrderNotificationType.Placed, Number, 1250, 0, Language.Ar).ToString());

    [Theory]
    [InlineData("بدلاً من واتساب: {what}")]
    [InlineData("هذه الرسالة لم تُرسل على واتساب")]
    [InlineData("المتجر يعمل بصندوق التجربة، فتصل كل رسائله إلى هذا البريد.")]
    [InlineData("إلى الرقم · القالب · اللغة · النص · الزر")]
    [InlineData("رمز التحقق {code}. لا تشاركيه مع أحد.")]
    public void The_email_of_the_test_mailbox_has_the_approved_words(string words)
    {
        Assert.Contains(words, Approved.Value, StringComparison.Ordinal);
        var code = MailboxEmail.ForCode(To, Phone, "482913", Language.Ar, "sign_in_code", "key");
        foreach (var part in words.Replace("{what}", "رمز التحقق", StringComparison.Ordinal)
            .Replace("{code}", "482913", StringComparison.Ordinal).Split(" · "))
        {
            // A code has no button.
            Assert.True(part == "الزر" || $"{code.Subject}\n{code.Text}".Contains(part, StringComparison.Ordinal), part);
        }
    }

    [Fact]
    public void Every_message_has_its_own_subject_there()
    {
        const string whats = "رمز التحقق · تغيّر رقم الحساب · وصلنا الطلب · تأكيد الطلب · خرج للتوصيل · تم التوصيل · أُلغي الطلب · متوفر من جديد";
        Assert.Contains($"| {whats} |", Approved.Value, StringComparison.Ordinal);
        EmailMessage[] emails =
        [
            MailboxEmail.ForCode(To, Phone, "482913", Language.Ar, "sign_in_code", "key"),
            MailboxEmail.ForPhoneChanged(To, Phone, Language.Ar, "phone_changed", "key"),
            .. Enum.GetValues<OrderNotificationType>().Select(type => MailboxEmail.For(
                To, Phone, WhatsAppTexts.ForOrder(type, Number, 100, 0, Language.Ar), Shop, "key")),
            MailboxEmail.For(To, Phone, WhatsAppTexts.BackInStock("فستان", "أسود، M", "dress", Language.Ar), Shop, "key"),
        ];

        Assert.Equal(whats.Split(" · ").Select(what => $"بدلاً من واتساب: {what}"), emails.Select(email => email.Subject));
        Assert.All(emails, email => Assert.DoesNotContain("1012345678", email.Subject, StringComparison.Ordinal));
        Assert.All(emails, email => Assert.Contains("+201012345678", email.Text, StringComparison.Ordinal));
    }

    [Fact]
    public void It_has_the_whole_message_and_the_link_of_its_button()
    {
        var message = WhatsAppTexts.ForOrder(OrderNotificationType.Placed, Number, 1100, 150, Language.En);

        var email = MailboxEmail.For(To, Phone, message, Shop, "order-7-1");

        Assert.Equal((To, "order-7-1"), (email.To, email.Key));
        foreach (var body in new[] { email.Text, WebUtility.HtmlDecode(email.Html) })
        {
            Assert.Contains("dk_order_placed_coupon", body, StringComparison.Ordinal);
            Assert.Contains(message.Text, body, StringComparison.Ordinal);
            Assert.Contains(WhatsAppTexts.ClosingEn, body, StringComparison.Ordinal);
            Assert.Contains("Open order", body, StringComparison.Ordinal);
            Assert.Contains($"https://shop.example.com/en/account/orders/{Number}", body, StringComparison.Ordinal);
        }

        Assert.Contains($"href=\"https://shop.example.com/en/account/orders/{Number}\"", email.Html, StringComparison.Ordinal);
    }

    [Fact]
    public void What_somebody_typed_is_text_in_it()
    {
        var message = WhatsAppTexts.BackInStock("<b>Dress</b>", "Black, M", "dress?color=black&size=m", Language.En);

        var email = MailboxEmail.For(To, Phone, message, Shop, "alert-7");

        Assert.DoesNotContain("<b>Dress", email.Html, StringComparison.Ordinal);
        Assert.Contains("href=\"https://shop.example.com/en/p/dress?color=black&amp;size=m\"", email.Html, StringComparison.Ordinal);
    }

    [Fact]
    public void The_old_number_is_told_in_the_approved_words()
    {
        foreach (var language in Enum.GetValues<Language>())
        {
            var email = MailboxEmail.ForPhoneChanged(To, Phone, language, "phone_changed", "key");
            var text = language == Language.En ? WhatsAppTexts.PhoneChangedEn : WhatsAppTexts.PhoneChangedAr;
            Assert.Contains(text, Approved.Value, StringComparison.Ordinal);
            Assert.Contains(text, email.Text, StringComparison.Ordinal);
        }
    }

    private static EmailAddress To { get; } = EmailAddress.Create("mailbox@example.com").Value;

    private static PhoneNumber Phone { get; } = PhoneNumber.CreateEgyptianMobile("01012345678").Value;

    private static StorefrontAddress Shop { get; } = new("https://shop.example.com");

    [GeneratedRegex(@"\{\{\d+\}\}")]
    private static partial Regex Place();
}
