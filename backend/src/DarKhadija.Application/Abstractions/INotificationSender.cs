using DarKhadija.Application.Notifications;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions;

/// <summary>What came out of asking WhatsApp to send a message (016).</summary>
public enum SendingOutcome
{
    /// <summary>WhatsApp has it. Whether it arrives is told later, by a report.</summary>
    Taken,

    /// <summary>It said no, so nothing was sent.</summary>
    Refused,

    /// <summary>Nobody was there, so nothing was sent.</summary>
    NotReached,

    /// <summary>It got the message and did not answer in time. Nobody knows what became of it.</summary>
    Unsure,
}

/// <param name="ProviderId">WhatsApp's id of a message it took.</param>
/// <param name="Code">WhatsApp's number for a refusal, listed in its documentation.</param>
/// <param name="HasNoWhatsApp">Refused for good: this number cannot be reached.</param>
public sealed record SendingAnswer(SendingOutcome Outcome, string? ProviderId = null, int? Code = null, bool HasNoWhatsApp = false)
{
    public static SendingAnswer NotReached { get; } = new(SendingOutcome.NotReached);

    public static SendingAnswer Unsure { get; } = new(SendingOutcome.Unsure);

    public static SendingAnswer Taken(string? providerId) => new(SendingOutcome.Taken, providerId);

    public static SendingAnswer Refused(int? code, bool hasNoWhatsApp) => new(SendingOutcome.Refused, Code: code, HasNoWhatsApp: hasNoWhatsApp);
}

/// <summary>
/// Hands a message to WhatsApp, or to the shop's test mailbox until there is an account at Meta (016). Called only by
/// handlers of the outbox. It asks once: WhatsApp cannot recognise a repeated message, so whoever calls decides about it.
/// </summary>
public interface INotificationSender
{
    /// <param name="mark">Comes back in every report about this message, see <see cref="MessageMark"/>.</param>
    Task<SendingAnswer> SendAsync(PhoneNumber phone, WhatsAppMessage message, MessageMark mark, CancellationToken cancellationToken);
}
