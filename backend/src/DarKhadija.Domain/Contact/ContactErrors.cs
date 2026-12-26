using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Contact;

public static class ContactErrors
{
    /// <summary>She, her phone number or everyone at her address sent too many (FR-005).</summary>
    public static Error TooManySent(TimeSpan wait) =>
        new("RATE_LIMITED", "Too many messages were sent.", ErrorType.RateLimited) { RetryAfter = wait };

    /// <summary>The check for bots ran and refused her browser (FR-007). With a new token she may try again.</summary>
    public static readonly Error CheckFailed = new(
        "CAPTCHA_FAILED", "The check did not go through. Try again with a new token.", ErrorType.Validation);

    /// <summary>For the staff. Its shopper may have deleted her account since the list was read.</summary>
    public static readonly Error NotFound = new("MESSAGE_NOT_FOUND", "There is no such message.", ErrorType.NotFound);

    /// <summary>For the staff: a colleague changed the message after it was read (FR-015).</summary>
    public static readonly Error OldVersion = new(
        "CONCURRENCY_CONFLICT", "This message was changed by someone else. Reload and try again.", ErrorType.Conflict);

    /// <summary>For the staff: a message in Spam is New again before it is anything else (FR-009).</summary>
    public static readonly Error IsSpam = new(
        "MESSAGE_IS_SPAM", "This message is marked as spam. It can only become new again.", ErrorType.Conflict);

    /// <summary>The same code as a request the validator refuses.</summary>
    internal static Error Invalid(IReadOnlyDictionary<string, string[]> fields) =>
        new("VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation) { Fields = fields };
}
