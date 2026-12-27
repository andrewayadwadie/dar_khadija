using DarKhadija.Domain.Common;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Customers;

/// <param name="IsNeeded">False while neither the terms nor the privacy policy is published.</param>
/// <param name="IsGiven">She ticked the box.</param>
public sealed record Agreement(bool IsNeeded, bool IsGiven);

/// <summary>
/// A shopper with an account. Her personal columns are empty only after she deleted it. Never IAudited: the audit
/// log is for admins and would keep what she may erase.
/// </summary>
public sealed class Customer : AuditableEntity<int>, IAggregateRoot
{
    /// <summary>Some signs become several letters when they are folded.</summary>
    public const int MaxSearchNameLength = 150;

    private Customer()
    {
    }

    public string? FullName { get; private set; }

    /// <summary>Her name as the staff's search compares it (012), whichever way it is written.</summary>
    public string? SearchName { get; private set; }

    public PhoneNumber? Phone { get; private set; }

    public DateTime PhoneVerifiedAt { get; private set; }

    public DateOnly? DateOfBirth { get; private set; }

    public Gender? Gender { get; private set; }

    public EmailAddress? Email { get; private set; }

    public Language PreferredLocale { get; private set; }

    /// <summary>Null when there was nothing to agree to. It is not consent to marketing messages.</summary>
    public DateTime? TermsAgreedAt { get; private set; }

    public bool IsBlocked { get; private set; }

    /// <summary>For the Owner and Managers alone; she is never told. This and what follows are there exactly while she is blocked (015).</summary>
    public string? BlockReason { get; private set; }

    public DateTime? BlockedAt { get; private set; }

    public int? BlockedByAdminId { get; private set; }

    public DateTime LastLoginAt { get; private set; }

    public DateTime? DeletedAt { get; private set; }

    public bool MaySignIn => !IsBlocked && DeletedAt is null;

    /// <param name="phone">Proven to be hers by a code just now.</param>
    public static Result<Customer> Register(
        PhoneNumber phone, CustomerDetails details, Language locale, Agreement agreement, DateTime now)
    {
        if (agreement is { IsNeeded: true, IsGiven: false })
        {
            return CustomerErrors.TermsRequired;
        }

        return new Customer
        {
            FullName = details.FullName,
            SearchName = SearchNameOf(details.FullName),
            Phone = phone,
            PhoneVerifiedAt = now,
            DateOfBirth = details.DateOfBirth,
            Gender = details.Gender,
            Email = details.Email,
            PreferredLocale = locale,
            TermsAgreedAt = agreement.IsNeeded ? now : null,
            LastLoginAt = now,
        };
    }

    public void SignedIn(DateTime now) => LastLoginAt = now;

    public void Change(CustomerDetails details, Language locale)
    {
        FullName = details.FullName;
        SearchName = SearchNameOf(details.FullName);
        DateOfBirth = details.DateOfBirth;
        Gender = details.Gender;
        Email = details.Email;
        PreferredLocale = locale;
    }

    /// <param name="phone">Proven to be hers by a code just now.</param>
    public void ChangePhone(PhoneNumber phone, DateTime now)
    {
        Phone = phone;
        PhoneVerifiedAt = now;
    }

    /// <summary>She can neither sign in nor order. Her orders and reviews stay as they are. The caller ends her sessions.</summary>
    /// <param name="reason">See <see cref="CustomerBlock"/>.</param>
    public Result Block(string? reason, int adminUserId, DateTime now)
    {
        if (IsBlocked)
        {
            return CustomerErrors.BlockChanged;
        }

        var checkedReason = CustomerBlock.CheckReason(reason);
        if (checkedReason.IsFailure)
        {
            return checkedReason.Error;
        }

        (IsBlocked, BlockReason, BlockedAt, BlockedByAdminId) = (true, checkedReason.Value, now, adminUserId);
        return Result.Success();
    }

    /// <summary>She may sign in again, with a new code. Nothing of the block is kept.</summary>
    public Result Unblock()
    {
        if (!IsBlocked)
        {
            return CustomerErrors.BlockChanged;
        }

        EndBlock();
        return Result.Success();
    }

    /// <summary>Final. The row stays only because orders point to it.</summary>
    public void Delete(DateTime now)
    {
        FullName = null;
        SearchName = null;
        Phone = null;
        DateOfBirth = null;
        Gender = null;
        Email = null;
        EndBlock();
        DeletedAt = now;
    }

    private void EndBlock() => (IsBlocked, BlockReason, BlockedAt, BlockedByAdminId) = (false, null, null, null);

    private static string SearchNameOf(string name)
    {
        var folded = ArabicTextNormalizer.Normalize(name);
        return folded.Length > MaxSearchNameLength ? folded[..MaxSearchNameLength] : folded;
    }
}
