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

    public static readonly Error PageNotFound = new("PAGE_NOT_FOUND", "There is no such page.", ErrorType.NotFound);

    public static Error PageIncomplete(IEnumerable<string> fields) => new(
        "PAGE_INCOMPLETE", "Publishing needs a title and text in both languages.", ErrorType.Validation)
    {
        Fields = Say(fields, "Needed before the page can be published."),
    };

    /// <summary>The same code as any other value over its limit. This one is known only after cleaning.</summary>
    public static Error BodyTooLong(IEnumerable<string> fields) => new(
        "VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation)
    {
        Fields = Say(fields, $"At most {PageContent.MaxBodyLength} characters."),
    };

    public static readonly Error GovernorateNotFound = new(
        "GOVERNORATE_NOT_FOUND", "There is no such governorate.", ErrorType.NotFound);

    public static readonly Error GovernorateNotServed = new(
        "GOVERNORATE_NOT_SERVED", "There is no delivery to this governorate.", ErrorType.Validation);

    /// <summary>An active governorate without a fee or delivery days. Names what is missing.</summary>
    public static Error GovernorateIncomplete(IEnumerable<string> fields) => new(
        "GOVERNORATE_INCOMPLETE", "An active governorate needs a shipping fee and delivery days.", ErrorType.Validation)
    {
        Fields = Say(fields, "Needed before the governorate can be active."),
    };

    /// <summary>Settings of another section's kind, such as a product count for the hero.</summary>
    public static readonly Error SectionSettingsMismatch = new(
        "HOME_SECTION_SETTINGS_MISMATCH", "These settings belong to another kind of section.", ErrorType.Validation);

    /// <summary>The same code as a request the validator refuses.</summary>
    public static Error Invalid(string field, string message) => Invalid([field], message);

    /// <inheritdoc cref="Invalid(string, string)"/>
    public static Error Invalid(IEnumerable<string> fields, string message) => new(
        "VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation)
    {
        Fields = Say(fields, message),
    };

    private static Dictionary<string, string[]> Say(IEnumerable<string> fields, string message) =>
        fields.ToDictionary(field => field, _ => (string[])[message]);
}
