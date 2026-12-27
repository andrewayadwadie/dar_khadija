using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Infrastructure.WhatsApp;

/// <summary>
/// In the place of WhatsApp until the shop has an account at Meta (016, FR-012): every code and message goes as an email to
/// one address of the shop, so all of it can be tried on the real server. The shop cannot be opened like this.
/// </summary>
/// <remarks>Codes do not take the way through the outbox (plan.md, Complexity Tracking): she waits for hers.</remarks>
internal sealed class MailboxSender(WhatsAppSettings settings, IEmailSender emails) : INotificationSender, IOtpSender
{
    private readonly EmailAddress _mailbox = settings.Mailbox
        ?? throw new InvalidOperationException("WhatsApp:Mode is Meta, so nothing goes to the test mailbox.");

    public async Task<SendingAnswer> SendAsync(
        PhoneNumber phone, WhatsAppMessage message, MessageMark mark, CancellationToken cancellationToken)
    {
        // The same at every try, so a mail program shows a repeated one once.
        var key = $"whatsapp-{mark.ToString().Replace(':', '-')}";
        var sent = await emails.SendAsync(MailboxEmail.For(_mailbox, phone, message, settings.Storefront, key), cancellationToken);
        return sent.IsSuccess ? SendingAnswer.Taken(providerId: null) : SendingAnswer.NotReached;
    }

    public Task<Result<Unit>> SendCodeAsync(PhoneNumber phone, string code, Language language, CancellationToken cancellationToken) =>
        SendAsync(
            MailboxEmail.ForCode(_mailbox, phone, code, language, settings.NameOf(nameof(MetaAccount.OtpTemplate)), NewKey()),
            cancellationToken);

    public Task<Result<Unit>> SendPhoneChangedAsync(PhoneNumber oldPhone, Language language, CancellationToken cancellationToken) =>
        SendAsync(
            MailboxEmail.ForPhoneChanged(
                _mailbox, oldPhone, language, settings.NameOf(nameof(MetaAccount.PhoneChangedTemplate)), NewKey()),
            cancellationToken);

    private static string NewKey() => $"whatsapp-{Guid.NewGuid():N}";

    private async Task<Result<Unit>> SendAsync(EmailMessage email, CancellationToken cancellationToken) =>
        (await emails.SendAsync(email, cancellationToken)).IsSuccess ? new Unit() : CustomerErrors.OtpProviderFailed;
}
