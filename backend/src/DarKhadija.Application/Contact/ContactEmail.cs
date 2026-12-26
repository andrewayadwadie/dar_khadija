using System.Globalization;
using System.Net;
using System.Text;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Contact;

/// <summary>
/// Writes the email the brand gets about a message (014, FR-012): in Arabic, in a layout old mail programs understand, and
/// with everything she typed as text. Its words were approved in docs/design/014/README.md.
/// </summary>
public static class ContactEmail
{
    private const string Heading = "رسالة جديدة من الموقع";

    private const string NotChecked = "لم يكتمل التحقق من المرسِلة، فقد تكون رسالة آلية.";

    private const string MessageTitle = "الرسالة";

    private const string Reply = "الرد على واتساب";

    private const string Open = "افتحي الرسالة في لوحة التحكم";

    private const string LastLine =
        "الرد على هذا البريد لا يصل إليها. وإذا رددتِ من هنا على واتساب، فغيّري حالة الرسالة في لوحة التحكم ليعرف الفريق أنها قيد المتابعة.";

    /// <summary>Keeps the plus in front of a phone number where only text decides the direction.</summary>
    private const char LeftToRightMark = '\u200E';

    private static readonly string[] Months =
    [
        "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
    ];

    public static EmailMessage Write(ContactMessage message, EmailAddress to, DashboardAddress dashboard)
    {
        ArgumentNullException.ThrowIfNull(message);
        ArgumentNullException.ThrowIfNull(dashboard);

        var topic = TopicOf(message.Type);
        Row[] rows =
        [
            new("الاسم", message.Name, "auto"),
            new("الهاتف", message.Phone.Value, "ltr"),
            new("الموضوع", topic),
            .. message.OrderNumber is { } number ? [new Row("رقم الطلب", number, "ltr")] : Array.Empty<Row>(),
            new("لغة الصفحة", message.Locale == Language.En ? "الإنجليزية" : "العربية"),
            new("وقت الإرسال (بتوقيت القاهرة)", TimeOf(message.SentAt)),
        ];
        var links = new Links(ReplyTo(message), dashboard.To(string.Create(CultureInfo.InvariantCulture, $"/messages/{message.Id}")));
        return new EmailMessage(
            to,
            $"{Heading}: {topic}، {message.Name}",
            HtmlOf(message, rows, links),
            TextOf(message, rows, links),
            string.Create(CultureInfo.InvariantCulture, $"contact-message-{message.Id}"));
    }

    private static string TopicOf(ContactMessageType type) => type switch
    {
        ContactMessageType.Inquiry => "استفسار",
        ContactMessageType.Complaint => "شكوى",
        ContactMessageType.OrderIssue => "مشكلة في طلب",
        ContactMessageType.Other => "موضوع آخر",
        _ => throw new ArgumentOutOfRangeException(nameof(type), type, "It has no words yet."),
    };

    /// <summary>In the language she wrote in, and without a name: addresses end up in histories and logs.</summary>
    private static string ReplyTo(ContactMessage message)
    {
        var greeting = message.Locale == Language.En
            ? "Hello, this is Dar Khadija about the message you sent us."
            : "مرحباً، معكِ دار خديجة بخصوص رسالتكِ إلينا.";
        return $"https://wa.me/{message.Phone.Value[1..]}?text={Uri.EscapeDataString(greeting)}";
    }

    /// <summary>Written out, because the names of the months differ between the servers' own language data.</summary>
    private static string TimeOf(DateTime utc)
    {
        var time = CairoTime.At(utc);
        var hour = time.Hour % 12 == 0 ? 12 : time.Hour % 12;
        var digits = string.Create(
            CultureInfo.InvariantCulture,
            $"{time.Day} {Months[time.Month - 1]} {time.Year}، {hour}:{time.Minute:00} {(time.Hour < 12 ? 'ص' : 'م')}");
        return string.Concat(digits.Select(sign => char.IsAsciiDigit(sign) ? (char)(sign - '0' + '٠') : sign));
    }

    private static string TextOf(ContactMessage message, Row[] rows, Links links)
    {
        var text = new StringBuilder(Heading).Append("\n\n");
        foreach (var row in rows)
        {
            text.Append(row.Title).Append(": ");
            if (row.Direction == "ltr")
            {
                text.Append(LeftToRightMark);
            }

            text.Append(row.Value).Append('\n');
        }

        if (!message.IsChecked)
        {
            text.Append('\n').Append(NotChecked).Append('\n');
        }

        return text
            .Append('\n').Append(MessageTitle).Append(":\n").Append(message.Message).Append("\n\n")
            .Append(Reply).Append(": ").Append(links.Reply).Append('\n')
            .Append(Open).Append(": ").Append(links.Open).Append("\n\n")
            .Append(LastLine).Append('\n')
            .ToString();
    }

    /// <summary>Tables, inline styles and the light colours of the tokens: mail programs know neither grids nor variables.</summary>
    private static string HtmlOf(ContactMessage message, Row[] rows, Links links)
    {
        var details = string.Concat(rows.Select(row => $"""
                      <tr>
                        <td style="padding:6px 0 6px 16px;color:#5C5753;font-size:14px;vertical-align:top;white-space:nowrap">{Encode(row.Title)}</td>
                        <td style="padding:6px 0;color:#272727;font-size:16px;vertical-align:top;word-break:break-word">{ValueOf(row)}</td>
                      </tr>

            """));
        var warning = message.IsChecked ? "" : $"""
                  <tr><td style="padding:0 24px 16px">
                    <p style="margin:0;padding:12px 16px;border-radius:8px;background:#FFF1D6;color:#8A5300;font-size:14px;line-height:1.7">{Encode(NotChecked)}</p>
                  </td></tr>

            """;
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
                  </td></tr>
                  <tr><td style="padding:0 24px 16px">
                    <table role="presentation" dir="rtl" cellpadding="0" cellspacing="0" style="text-align:start">
            {details}        </table>
                  </td></tr>
            {warning}      <tr><td style="padding:0 24px 24px">
                    <h2 style="margin:0 0 8px;color:#5C1F33;font-size:16px;line-height:1.5">{Encode(MessageTitle)}</h2>
                    <div dir="auto" style="padding:16px;border-radius:8px;background:#E9F3EC;color:#272727;font-size:16px;line-height:1.8;word-break:break-word">{Lines(message.Message)}</div>
                  </td></tr>
                  <tr><td style="padding:0 24px 24px">
                    <a href="{Encode(links.Reply)}" style="display:inline-block;margin:0 0 12px 12px;padding:12px 24px;border-radius:8px;background:#FF66C4;color:#4A1729;font-size:16px;font-weight:bold;text-decoration:none">{Encode(Reply)}</a>
                    <a href="{Encode(links.Open)}" style="display:inline-block;margin:0 0 12px;padding:11px 24px;border:1px solid #74897A;border-radius:8px;color:#5C1F33;font-size:16px;text-decoration:none">{Encode(Open)}</a>
                  </td></tr>
                  <tr><td style="padding:16px 24px 24px;border-top:1px solid #D7E5DB">
                    <p style="margin:0;color:#5C5753;font-size:14px;line-height:1.7">{Encode(LastLine)}</p>
                  </td></tr>
                  </table>
                </td></tr>
              </table>
            </body>
            </html>
            """;
    }

    private static string ValueOf(Row row) =>
        row.Direction is { } direction ? $"""<span dir="{direction}">{Encode(row.Value)}</span>""" : Encode(row.Value);

    private static string Lines(string text) => string.Join("<br>", text.Split('\n').Select(Encode));

    private static string Encode(string text) => WebUtility.HtmlEncode(text);

    /// <param name="Direction">Of what she typed, which may be in another language than the email.</param>
    private sealed record Row(string Title, string Value, string? Direction = null);

    private sealed record Links(string Reply, string Open);
}
