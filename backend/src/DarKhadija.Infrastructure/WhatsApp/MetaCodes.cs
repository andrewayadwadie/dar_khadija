namespace DarKhadija.Infrastructure.WhatsApp;

/// <summary>
/// The numbers of Meta's refusals that the shop tells apart, from its list of error codes (read 27 December 2026):
/// https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes
/// </summary>
internal static class MetaCodes
{
    /// <summary>No WhatsApp on this number, terms not accepted, or a version that is too old.</summary>
    private const int Undeliverable = 131026;

    /// <summary>While the account is being tried out: not one of the numbers it may write to.</summary>
    private const int NotOnTestList = 131030;

    /// <summary>Whatever is tried again, this number does not get the message.</summary>
    public static bool HasNoWhatsApp(int? code) => code is Undeliverable or NotOnTestList;
}
