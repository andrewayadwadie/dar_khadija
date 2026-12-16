using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Settings;

public static class SettingsErrors
{
    /// <summary>The same code as any other edit conflict, so the dashboard explains it the same way.</summary>
    public static readonly Error OldVersion = new(
        "CONCURRENCY_CONFLICT", "These settings were changed by someone else. Reload and try again.", ErrorType.Conflict);

    public static readonly Error PhoneNotFound = new("PHONE_NOT_FOUND", "There is no such phone number.", ErrorType.NotFound);

    public static readonly Error PhoneLimitReached = new(
        "PHONE_LIMIT_REACHED", $"At most {StorePhone.MaxCount} phone numbers.", ErrorType.Conflict);

    public static readonly Error PrimaryNotWhatsApp = new(
        "PRIMARY_PHONE_NOT_WHATSAPP", "Only a WhatsApp number can be the primary one.", ErrorType.Validation)
    {
        Fields = new Dictionary<string, string[]>
        {
            ["isPrimaryWhatsApp"] = ["Only a WhatsApp number can be the primary one."],
        },
    };

    public static readonly Error SocialLinkNotFound = new(
        "SOCIAL_LINK_NOT_FOUND", "There is no such social link.", ErrorType.NotFound);

    public static readonly Error SocialLinkLimitReached = new(
        "SOCIAL_LINK_LIMIT_REACHED", $"At most {SocialLink.MaxCount} social links.", ErrorType.Conflict);
}
