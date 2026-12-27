using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Customers;

public static class CustomerErrors
{
    public static readonly Error PhoneMissing = new("PHONE_INVALID", "A phone number is required.", ErrorType.Validation);

    public static readonly Error OtpBusy = new(
        "OTP_BUSY", "Too many codes were sent. Try again later.", ErrorType.Unavailable);

    /// <summary>Also for a challenge that never existed or belongs to another purpose or customer.</summary>
    public static readonly Error OtpExpired = new("OTP_EXPIRED", "The code has expired. Ask for a new one.", ErrorType.Gone);

    public static readonly Error OtpLocked = new(
        "OTP_LOCKED", "Too many wrong tries. Ask for a new code.", ErrorType.Gone);

    public static readonly Error OtpProviderFailed = new(
        "OTP_PROVIDER_FAILED", "The message could not be sent.", ErrorType.ProviderFailed);

    public static readonly Error RegistrationExpired = new(
        "REGISTRATION_EXPIRED", "The phone was verified too long ago. Ask for a new code.", ErrorType.Gone);

    public static readonly Error AgeTooYoung = new(
        "AGE_TOO_YOUNG", $"She must be at least {CustomerDetails.MinAge} years old.", ErrorType.Validation);

    public static readonly Error TermsRequired = new(
        "TERMS_REQUIRED", "She must agree to the terms and the privacy policy.", ErrorType.Validation);

    /// <summary>Said only after a code proved that the phone is hers.</summary>
    public static readonly Error PhoneTaken = new("PHONE_TAKEN", "This phone already has an account.", ErrorType.Conflict);

    /// <summary>She may know this at once: it is her own number.</summary>
    public static readonly Error PhoneIsHers = Invalid(
        new Dictionary<string, string[]> { ["newPhone"] = ["The account already uses this phone."] });

    /// <summary>Said only after a correct code.</summary>
    public static readonly Error Blocked = new("CUSTOMER_BLOCKED", "This account cannot sign in.", ErrorType.Forbidden);

    /// <summary>For the staff. Also for one who deleted her account.</summary>
    public static readonly Error NotFound = new("CUSTOMER_NOT_FOUND", "There is no such customer.", ErrorType.NotFound);

    /// <summary>Another admin blocked or unblocked her first.</summary>
    public static readonly Error BlockChanged = new(
        "CUSTOMER_BLOCK_CHANGED", "This customer was blocked or unblocked meanwhile.", ErrorType.Conflict);

    public static readonly Error SessionEnded = new(
        "SESSION_ENDED", "The session has ended. Sign in again.", ErrorType.Unauthorized);

    public static readonly Error AddressLimit = new(
        "ADDRESS_LIMIT", $"At most {CustomerAddress.MaxCount} addresses.", ErrorType.Conflict);

    /// <summary>Also for an address of another customer.</summary>
    public static readonly Error AddressNotFound = new("ADDRESS_NOT_FOUND", "There is no such address.", ErrorType.NotFound);

    public static Error OtpCooldown(TimeSpan wait) => new(
        "OTP_COOLDOWN", "A code was sent a moment ago.", ErrorType.RateLimited) { RetryAfter = wait };

    public static Error OtpRateLimited(TimeSpan wait) => new(
        "OTP_RATE_LIMITED", "Too many codes were asked for.", ErrorType.RateLimited) { RetryAfter = wait };

    public static Error OtpInvalid(int wrongTries) => new(
        "OTP_INVALID", "The code is incorrect.", ErrorType.Validation) { AttemptsLeft = OtpPolicy.TriesLeft(wrongTries) };

    /// <summary>The same code as a request the validator refuses.</summary>
    internal static Error Invalid(IReadOnlyDictionary<string, string[]> fields) => new(
        "VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation) { Fields = fields };
}
