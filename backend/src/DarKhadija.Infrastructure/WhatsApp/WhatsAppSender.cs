using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Infrastructure.WhatsApp;

/// <summary>Codes, and the word to an old number, through Meta. Tried once more when Meta has a bad moment: she is waiting.</summary>
internal sealed class WhatsAppSender(WhatsAppClient client, WhatsAppSettings settings, IClock clock) : IOtpSender
{
    /// <summary>Meta wants the code twice: for the text and for the copy button.</summary>
    public Task<Result<Unit>> SendCodeAsync(
        PhoneNumber phone, string code, Language language, CancellationToken cancellationToken) =>
        SendAsync(phone, settings.Meta!.OtpTemplate, language, [code], code, MessageMark.ForCode(clock.UtcNow), cancellationToken);

    /// <summary>Without a mark: nothing is done with a report about it.</summary>
    public Task<Result<Unit>> SendPhoneChangedAsync(
        PhoneNumber oldPhone, Language language, CancellationToken cancellationToken) =>
        SendAsync(oldPhone, settings.Meta!.PhoneChangedTemplate, language, [], button: null, mark: null, cancellationToken);

    private async Task<Result<Unit>> SendAsync(
        PhoneNumber phone, string template, Language language, IReadOnlyList<string> body, string? button, MessageMark? mark,
        CancellationToken cancellationToken)
    {
        var answer = await client.SendAsync(
            WhatsAppClient.PatientHttpClient, phone, template, language, body, button, mark, cancellationToken);
        return answer.Outcome is SendingOutcome.Taken ? new Unit() : CustomerErrors.OtpProviderFailed;
    }
}
