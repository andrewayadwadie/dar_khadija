using System.Diagnostics.CodeAnalysis;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Admins;

/// <summary>
/// Someone who works in the dashboard. Changes to passwords and two-factor sign-in are marked
/// <see cref="NotAuditedAttribute"/> because the use cases record them as security entries.
/// </summary>
public sealed class AdminUser : AuditableEntity<int>, IAggregateRoot, IAudited
{
    public const int MaxFailedAttempts = 5;

    public static readonly TimeSpan FailureWindow = TimeSpan.FromMinutes(15);

    public static readonly TimeSpan LockoutTime = TimeSpan.FromMinutes(15);

    private AdminUser()
    {
    }

    public AdminUser(string email, string fullName, AdminRole role, string passwordHash, bool mustChangePassword, DateTime now)
    {
        Email = NormalizeEmail(email);
        FullName = fullName;
        Role = role;
        PasswordHash = passwordHash;
        MustChangePassword = mustChangePassword;
        PasswordChangedAt = now;
        IsActive = true;
    }

    /// <summary>Always normalised, so it can be compared directly.</summary>
    public string Email { get; private set; } = "";

    public string FullName { get; private set; } = "";

    public AdminRole Role { get; private set; }

    public bool IsActive { get; private set; }

    [NotAudited]
    public string PasswordHash { get; private set; } = "";

    [NotAudited]
    public bool MustChangePassword { get; private set; }

    /// <summary>When the password was last set, by anyone; null when not known.</summary>
    [NotAudited]
    public DateTime? PasswordChangedAt { get; private set; }

    [NotAudited]
    public bool TwoFactorEnabled { get; private set; }

    /// <summary>Null while two-factor sign-in is off, and when not known.</summary>
    [NotAudited]
    public DateTime? TwoFactorEnabledAt { get; private set; }

    /// <summary>Encrypted. Set but not enabled while setup waits for the first code.</summary>
    [NotAudited]
    public string? TwoFactorSecretProtected { get; private set; }

    [NotAudited]
    public IReadOnlyList<string> RecoveryCodeHashes { get; private set; } = [];

    /// <summary>The time step of the last accepted code. A code cannot be used twice.</summary>
    [NotAudited]
    public long? LastTwoFactorStep { get; private set; }

    [NotAudited]
    public int FailedAttempts { get; private set; }

    [NotAudited]
    public DateTime? FirstFailedAttemptAt { get; private set; }

    [NotAudited]
    public DateTime? LockoutEndsAt { get; private set; }

    [NotAudited]
    public DateTime? LastLoginAt { get; private set; }

    /// <summary>"ar" or "en"; null when never chosen.</summary>
    public string? PreferredLocale { get; private set; }

    /// <summary>"light" or "dark"; null follows the device.</summary>
    public string? PreferredTheme { get; private set; }

    public static string NormalizeEmail(string email)
    {
        ArgumentNullException.ThrowIfNull(email);
#pragma warning disable CA1308 // Emails are shown to people, so lower case.
        return email.Trim().ToLowerInvariant();
#pragma warning restore CA1308
    }

    [MemberNotNullWhen(true, nameof(LockoutEndsAt))]
    public bool IsLocked(DateTime now) => LockoutEndsAt > now;

    /// <summary>Counts a wrong password or code. True when this one locks the account.</summary>
    public bool RecordFailure(DateTime now)
    {
        if (IsLocked(now))
        {
            return false;
        }

        if (FirstFailedAttemptAt is not { } first || now - first >= FailureWindow)
        {
            FirstFailedAttemptAt = now;
            FailedAttempts = 0;
        }

        FailedAttempts++;
        if (FailedAttempts < MaxFailedAttempts)
        {
            return false;
        }

        ClearFailures();
        LockoutEndsAt = now + LockoutTime;
        return true;
    }

    /// <summary>Every step of signing in has passed.</summary>
    public void CompleteSignIn(DateTime now)
    {
        ClearFailures();
        LastLoginAt = now;
    }

    public void ChangePassword(string passwordHash, DateTime now)
    {
        PasswordHash = passwordHash;
        MustChangePassword = false;
        PasswordChangedAt = now;
    }

    /// <summary>Someone else chose this password, so she must replace it when she signs in.</summary>
    public void ResetPassword(string temporaryPasswordHash, DateTime now)
    {
        PasswordHash = temporaryPasswordHash;
        MustChangePassword = true;
        PasswordChangedAt = now;
        ClearFailures();
    }

    public void Rename(string fullName) => FullName = fullName;

    public void ChangeRole(AdminRole role) => Role = role;

    public void SetActive(bool isActive) => IsActive = isActive;

    public void SetPreferences(string? locale, string? theme)
    {
        PreferredLocale = locale;
        PreferredTheme = theme;
    }

    public Result BeginTwoFactorSetup(string secretProtected)
    {
        if (TwoFactorEnabled)
        {
            return AdminErrors.TwoFactorAlreadyOn;
        }

        TwoFactorSecretProtected = secretProtected;
        return Result.Success();
    }

    public void EnableTwoFactor(long acceptedStep, IReadOnlyList<string> recoveryCodeHashes, DateTime now)
    {
        TwoFactorEnabled = true;
        TwoFactorEnabledAt = now;
        LastTwoFactorStep = acceptedStep;
        RecoveryCodeHashes = recoveryCodeHashes;
    }

    public void ReplaceRecoveryCodes(IReadOnlyList<string> recoveryCodeHashes) => RecoveryCodeHashes = recoveryCodeHashes;

    public void DisableTwoFactor()
    {
        TwoFactorEnabled = false;
        TwoFactorEnabledAt = null;
        TwoFactorSecretProtected = null;
        RecoveryCodeHashes = [];
        LastTwoFactorStep = null;
    }

    /// <summary>False when this code, or a newer one, was already used.</summary>
    public bool TryUseTwoFactorStep(long step)
    {
        if (LastTwoFactorStep >= step)
        {
            return false;
        }

        LastTwoFactorStep = step;
        return true;
    }

    /// <summary>Each recovery code works once.</summary>
    public bool TryUseRecoveryCode(string codeHash)
    {
        if (!RecoveryCodeHashes.Contains(codeHash))
        {
            return false;
        }

        RecoveryCodeHashes = [.. RecoveryCodeHashes.Where(hash => hash != codeHash)];
        return true;
    }

    private void ClearFailures()
    {
        FailedAttempts = 0;
        FirstFailedAttemptAt = null;
        LockoutEndsAt = null;
    }
}
