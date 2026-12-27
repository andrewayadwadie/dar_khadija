using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Admins;

public static class AdminErrors
{
    /// <summary>The same answer for a wrong password, an unknown email and an inactive admin.</summary>
    public static readonly Error InvalidCredentials = new(
        "AUTH_INVALID_CREDENTIALS", "Email or password is incorrect.", ErrorType.Unauthorized);

    public static readonly Error SessionEnded = new(
        "AUTH_SESSION_ENDED", "The session has ended. Sign in again.", ErrorType.Unauthorized);

    public static readonly Error TokenReused = new(
        "AUTH_TOKEN_REUSED", "The session was ended for safety. Sign in again.", ErrorType.Unauthorized);

    public static readonly Error ChallengeExpired = new(
        "AUTH_CHALLENGE_EXPIRED", "This step has expired. Sign in again.", ErrorType.Unauthorized);

    public static readonly Error PasswordWrong = new(
        "AUTH_PASSWORD_WRONG", "The current password is incorrect.", ErrorType.Validation);

    public static readonly Error PasswordTooShort = new(
        "PASSWORD_TOO_SHORT", "The password needs at least 10 characters.", ErrorType.Validation);

    public static readonly Error PasswordTooLong = new(
        "PASSWORD_TOO_LONG", "The password is longer than 128 characters.", ErrorType.Validation);

    public static readonly Error PasswordTooCommon = new(
        "PASSWORD_TOO_COMMON", "The password is on the list of common passwords.", ErrorType.Validation);

    public static readonly Error PasswordUnchanged = new(
        "PASSWORD_UNCHANGED", "The new password must differ from the old one.", ErrorType.Validation);

    public static readonly Error TwoFactorInvalid = new(
        "AUTH_2FA_INVALID", "The code is incorrect or was already used.", ErrorType.Validation);

    public static readonly Error TwoFactorRequired = new(
        "TWO_FACTOR_REQUIRED", "Two-factor sign-in is required for every admin.", ErrorType.Conflict);

    public static readonly Error TwoFactorAlreadyOn = new(
        "TWO_FACTOR_ALREADY_ON", "Two-factor sign-in is already on.", ErrorType.Conflict);

    public static readonly Error TwoFactorNotStarted = new(
        "TWO_FACTOR_NOT_STARTED", "Two-factor sign-in is not set up.", ErrorType.Conflict);

    public static readonly Error OwnerTwoFactorNeeded = new(
        "OWNER_TWO_FACTOR_NEEDED", "Set up your own two-factor sign-in first.", ErrorType.Conflict);

    public static readonly Error LastOwner = new(
        "ADMIN_LAST_OWNER", "At least one active Owner must exist.", ErrorType.Conflict);

    public static readonly Error OwnerExists = new(
        "ADMIN_OWNER_EXISTS", "An Owner already exists.", ErrorType.Conflict);

    public static readonly Error EmailTaken = new(
        "ADMIN_EMAIL_TAKEN", "Another admin uses this email.", ErrorType.Conflict);

    public static readonly Error OwnAccount = new(
        "ADMIN_OWN_ACCOUNT", "Use your profile to change your own account.", ErrorType.Conflict);

    public static readonly Error NotFound = new(
        "ADMIN_NOT_FOUND", "No admin has this id or email.", ErrorType.NotFound);

    /// <summary>The same answer for another admin's session and for one that does not exist (016).</summary>
    public static readonly Error SessionNotFound = new(
        "SESSION_NOT_FOUND", "You have no session with this id.", ErrorType.NotFound);

    /// <summary>
    /// Says when the lockout ends, rounded up to whole seconds: the same form whether or not the email has an
    /// account, and never a moment at which she would still be refused.
    /// </summary>
    public static Error Locked(DateTime endsAt)
    {
        var pastSecond = endsAt.Ticks % TimeSpan.TicksPerSecond;
        return new Error("AUTH_LOCKED", "Too many failed attempts. Try again later.", ErrorType.RateLimited)
        {
            LockoutEndsAt = pastSecond == 0 ? endsAt : endsAt.AddTicks(TimeSpan.TicksPerSecond - pastSecond),
        };
    }
}
