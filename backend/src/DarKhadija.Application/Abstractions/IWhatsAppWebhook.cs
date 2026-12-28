using DarKhadija.Application.Notifications;

namespace DarKhadija.Application.Abstractions;

/// <summary>What WhatsApp says about a message it took.</summary>
public enum DeliveryReportKind
{
    Sent,

    /// <summary>It is on her phone. That she read it is not told apart, and not kept.</summary>
    Arrived,
    Failed,
}

/// <param name="ProviderId">WhatsApp's own id of the message.</param>
/// <param name="Code">Why it failed, listed in WhatsApp's documentation.</param>
/// <param name="HasNoWhatsApp">This number cannot be reached.</param>
public sealed record DeliveryReport(
    MessageMark Mark, DeliveryReportKind Kind, DateTime At, string? ProviderId = null, int? Code = null, bool HasNoWhatsApp = false);

/// <summary>What Meta sends to /webhooks/whatsapp (016). Anybody can call that address, so only signed calls count.</summary>
public interface IWhatsAppWebhook
{
    /// <summary>Whether this is the word that the shop gave Meta when the webhook was set up.</summary>
    bool IsOurToken(string? token);

    /// <summary>
    /// The reports in a call. Those about messages this shop did not mark are left out, and so is everything else Meta
    /// sends there. Numbers in it are never read.
    /// </summary>
    /// <param name="signature">The header X-Hub-Signature-256, made from the raw body.</param>
    /// <returns>Null when Meta did not sign this body.</returns>
    IReadOnlyList<DeliveryReport>? Read(ReadOnlySpan<byte> body, string? signature);
}
