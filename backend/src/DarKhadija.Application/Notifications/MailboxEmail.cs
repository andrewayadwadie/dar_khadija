using System.Net;
using System.Text;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Notifications;

/// <summary>
/// The email that stands in for a WhatsApp message while the shop has no account at Meta (016, FR-012). It goes to the shop
/// itself, in Arabic like its other emails. Its words were approved in docs/design/016/README.md.
/// </summary>
public static class MailboxEmail
{
    private const string Heading = "هذه الرسالة لم تُرسل على واتساب";

    private const string Why = "المتجر يعمل بصندوق التجربة، فتصل كل رسائله إلى هذا البريد.";

    /// <summary>Keeps the plus in front of a phone number where only text decides the direction.</summary>
    private const char LeftToRightMark = '\u200E';

    public static EmailMessage For(EmailAddress to, PhoneNumber phone, WhatsAppMessage message, StorefrontAddress storefront, string key)
    {
        ArgumentNullException.ThrowIfNull(message);
        ArgumentNullException.ThrowIfNull(storefront);
        return Write(
            to, phone, message.Template.Subject, message.Template.Name, message.Language, message.Text,
            new Button(message.ButtonText, storefront.To(message.Language, message.ButtonPath)), key);
    }

    /// <param name="template">Its name at Meta, or of the setting that will hold it.</param>
    public static EmailMessage ForCode(EmailAddress to, PhoneNumber phone, string code, Language language, string template, string key) =>
        Write(to, phone, "رمز التحقق", template, language, $"رمز التحقق {code}. لا تشاركيه مع أحد.", button: null, key, hasClosing: false);

    /// <param name="template">Its name at Meta, or of the setting that will hold it.</param>
    public static EmailMessage ForPhoneChanged(EmailAddress to, PhoneNumber oldPhone, Language language, string template, string key) =>
        Write(
            to, oldPhone, "تغيّر رقم الحساب", template, language,
            language == Language.En ? WhatsAppTexts.PhoneChangedEn : WhatsAppTexts.PhoneChangedAr, button: null, key);

    /// <param name="hasClosing">Meta writes the text of a code itself, so that one has no closing line of ours.</param>
    private static EmailMessage Write(
        EmailAddress to, PhoneNumber phone, string what, string template, Language language, string text, Button? button, string key,
        bool hasClosing = true)
    {
        ArgumentNullException.ThrowIfNull(phone);
        var isEnglish = language == Language.En;
        var whole = hasClosing ? $"{text}\n{(isEnglish ? WhatsAppTexts.ClosingEn : WhatsAppTexts.ClosingAr)}" : text;
        Row[] rows =
        [
            new("إلى الرقم", phone.Value, IsLatin: true),
            new("القالب", template, IsLatin: true),
            new("اللغة", isEnglish ? "الإنجليزية" : "العربية", IsLatin: false),
        ];
        return new EmailMessage(to, $"بدلاً من واتساب: {what}", HtmlOf(rows, whole, button), TextOf(rows, whole, button), key);
    }

    private static string TextOf(Row[] rows, string text, Button? button)
    {
        var body = new StringBuilder(Heading).Append('\n').Append(Why).Append("\n\n");
        foreach (var row in rows)
        {
            body.Append(row.Title).Append(": ");
            if (row.IsLatin)
            {
                body.Append(LeftToRightMark);
            }

            body.Append(row.Value).Append('\n');
        }

        body.Append("النص:\n").Append(text).Append('\n');
        if (button is not null)
        {
            body.Append("الزر: ").Append(button.Text).Append('\n').Append(button.Address).Append('\n');
        }

        return body.ToString();
    }

    /// <summary>Tables, inline styles and the light colours of the tokens: mail programs know neither grids nor variables.</summary>
    private static string HtmlOf(Row[] rows, string text, Button? button)
    {
        var details = string.Concat(rows.Select(row => LineOf(
            row.Title, row.IsLatin ? $"""<span dir="ltr">{Encode(row.Value)}</span>""" : Encode(row.Value))));
        var link = button is null ? "" : LineOf(
            "الزر",
            $"""<a dir="auto" href="{Encode(button.Address)}" style="color:#5C1F33">{Encode(button.Text)}</a><br><span dir="ltr" style="font-size:14px;color:#5C5753">{Encode(button.Address)}</span>""");
        return $"""
            <!doctype html>
            <html lang="ar" dir="rtl">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <meta name="color-scheme" content="light">
              <title>{Encode(Heading)}</title>
            </head>
            <body dir="rtl" style="margin:0;padding:0;background:#F6FAF7">
              <table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="background:#F6FAF7;font-family:Tahoma,Arial,sans-serif;text-align:start">
                <tr><td align="center" style="padding:24px 12px">
                  <table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #D7E5DB;border-radius:12px;text-align:start">
                  <tr><td style="padding:24px 24px 8px">
                    <h1 style="margin:0;color:#5C1F33;font-size:22px;line-height:1.5">{Encode(Heading)}</h1>
                    <p style="margin:8px 0 0;color:#5C5753;font-size:14px;line-height:1.7">{Encode(Why)}</p>
                  </td></tr>
                  <tr><td style="padding:8px 24px 24px">
                    <table role="presentation" dir="rtl" cellpadding="0" cellspacing="0" style="text-align:start">
            {details}{LineOf("النص", $"""<div dir="auto" style="padding:16px;border-radius:8px;background:#E9F3EC;line-height:1.8">{string.Join("<br>", text.Split('\n').Select(Encode))}</div>""")}{link}        </table>
                  </td></tr>
                  </table>
                </td></tr>
              </table>
            </body>
            </html>
            """;
    }

    /// <param name="value">HTML.</param>
    private static string LineOf(string title, string value) => $"""
                  <tr>
                    <td style="padding:6px 0 6px 16px;color:#5C5753;font-size:14px;vertical-align:top;white-space:nowrap">{Encode(title)}</td>
                    <td style="padding:6px 0;color:#272727;font-size:16px;vertical-align:top;word-break:break-word">{value}</td>
                  </tr>

        """;

    private static string Encode(string text) => WebUtility.HtmlEncode(text);

    private sealed record Row(string Title, string Value, bool IsLatin);

    private sealed record Button(string Text, string Address);
}
