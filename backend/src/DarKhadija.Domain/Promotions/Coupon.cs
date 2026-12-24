using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Promotions;

/// <summary>What orders have done with a coupon, for deciding what may still change.</summary>
/// <param name="HasOrders">Also cancelled ones: they name the code too.</param>
/// <param name="Uses">Orders that were not cancelled.</param>
public sealed record CouponUse(bool HasOrders, int Uses);

/// <summary>
/// A discount code, or a batch of codes that work once each (012). Whether it fits a bag is up to
/// <see cref="CouponCheck"/>. Orders never change it, so its version changes only through admins.
/// </summary>
/// <remarks>Its uses are counted from the orders and stored nowhere else.</remarks>
public sealed class Coupon : AuditableEntity<int>, IAggregateRoot, IAudited
{
    public const int MaxNameLength = 100;

    public const int MaxTitleLength = 100;

    public const int MaxDescriptionLength = 300;

    public const int MaxCategories = 100;

    public const int MaxProducts = 200;

    public const int MaxCustomers = 200;

    /// <summary>The highest amount, limit or number of pieces. Far above any real one.</summary>
    public const int MaxNumber = 1_000_000;

    private readonly List<CouponCode> _codes = [];

    private readonly List<CouponCustomer> _customers = [];

    private Coupon()
    {
    }

    public string Name { get; private set; } = null!;

    /// <summary>The only code, or null for a batch. It is among <see cref="Codes"/> too.</summary>
    public string? Code { get; private set; }

    /// <summary>What every code of a batch starts with, or null when there is one code.</summary>
    public string? CodePrefix { get; private set; }

    public int CodesCount { get; private set; }

    public LocalizedText? Title { get; private set; }

    public LocalizedText? Description { get; private set; }

    public CouponType Type { get; private set; }

    public decimal? Value { get; private set; }

    public decimal? MaxDiscount { get; private set; }

    public decimal? MinSubtotal { get; private set; }

    public int? MinItems { get; private set; }

    public DateTime StartsAt { get; private set; }

    public DateTime? EndsAt { get; private set; }

    public int? UsageLimit { get; private set; }

    public int? PerCustomerLimit { get; private set; }

    public bool FirstOrderOnly { get; private set; }

    public bool ExcludeSaleItems { get; private set; }

    public CouponScope Scope { get; private set; }

    /// <summary>In ascending order, as all three lists. One that was deleted since stays here and counts for nothing.</summary>
    public IReadOnlyList<int> CategoryIds { get; private set; } = [];

    public IReadOnlyList<int> ProductIds { get; private set; } = [];

    public IReadOnlyList<int> ExcludedProductIds { get; private set; } = [];

    public bool OnlyChosenCustomers { get; private set; }

    /// <summary>When the chosen customers last changed, so that the audit log knows of it without naming anyone.</summary>
    [AuditedWithoutValue]
    public DateTime? CustomersChangedAt { get; private set; }

    public bool IsActive { get; private set; }

    /// <summary>When it was deleted although orders have it. It never comes back.</summary>
    public DateTime? ArchivedAt { get; private set; }

    public byte[] RowVersion { get; private set; } = [];

    public bool IsBatch => CodePrefix is not null;

    /// <summary>After a load only when they were loaded too, like <see cref="Customers"/>.</summary>
    public IReadOnlyList<CouponCode> Codes => _codes;

    public IReadOnlyList<CouponCustomer> Customers => _customers;

    /// <summary>How many orders may have it: its limit, and for a batch one for each code. Null for any number.</summary>
    public int? MostUses => IsBatch ? CodesCount : UsageLimit;

    /// <summary>A coupon with one code. Whether another coupon has the code is up to the caller.</summary>
    public static Result<Coupon> Create(CouponTerms terms, string? code, DateTime now)
    {
        var problems = new CouponTermsCheck(terms, isBatch: false);
        var cleaned = problems.Code(code);
        if (problems.Error is { } error)
        {
            return error;
        }

        var coupon = new Coupon();
        coupon.TakeCode(cleaned);
        coupon.Apply(terms, now);
        return coupon;
    }

    /// <summary>Codes that work once each under the same terms (FR-005a). Their number never changes.</summary>
    public static Result<Coupon> CreateBatch(CouponTerms terms, string? prefix, int codesCount, DateTime now)
    {
        var problems = new CouponTermsCheck(terms, isBatch: true);
        var cleaned = problems.Batch(prefix, codesCount);
        if (problems.Error is { } error)
        {
            return error;
        }

        var coupon = new Coupon { CodePrefix = cleaned, CodesCount = codesCount };
        coupon._codes.AddRange(CouponCode.Draw(cleaned, codesCount).Select(code => new CouponCode(code)));
        coupon.Apply(terms, now);
        return coupon;
    }

    /// <summary>Refused when the coupon changed since <paramref name="version"/> was read.</summary>
    public Result CheckVersion(IReadOnlyList<byte> version) =>
        version.SequenceEqual(RowVersion) ? Result.Success() : CouponErrors.OldVersion;

    /// <summary>
    /// Replaces the terms, and the code of a coupon with one. Needs the customers, and the code when it may change.
    /// Orders that have the coupon keep what they were placed with.
    /// </summary>
    /// <param name="code">Null for a batch, whose codes stay.</param>
    public Result Change(CouponTerms terms, string? code, CouponUse use, DateTime now)
    {
        ArgumentNullException.ThrowIfNull(terms);
        ArgumentNullException.ThrowIfNull(use);
        if (ArchivedAt is not null)
        {
            return CouponErrors.Archived;
        }

        var problems = new CouponTermsCheck(terms, IsBatch);
        var cleaned = IsBatch ? problems.NoCode(code) : problems.Code(code);
        if (problems.Error is { } error)
        {
            return error;
        }

        if (use.HasOrders && (terms.Type != Type || cleaned != Code))
        {
            return CouponErrors.Locked;
        }

        if (terms.UsageLimit < use.Uses)
        {
            return CouponErrors.LimitBelowUses;
        }

        if (cleaned is not null && cleaned != Code)
        {
            TakeCode(cleaned);
        }

        Apply(terms, now);
        return Result.Success();
    }

    public Result SetActive(bool isActive)
    {
        if (ArchivedAt is not null)
        {
            return CouponErrors.Archived;
        }

        IsActive = isActive;
        return Result.Success();
    }

    /// <summary>Instead of deleting a coupon that orders have (FR-004).</summary>
    public Result Archive(DateTime now)
    {
        if (ArchivedAt is not null)
        {
            return CouponErrors.Archived;
        }

        ArchivedAt = now;
        return Result.Success();
    }

    /// <summary>The first that is true. The dashboard's filter has the same rules as a query (CouponSelection).</summary>
    /// <param name="uses">Orders that were not cancelled.</param>
    public CouponStatus StatusAt(DateTime now, int uses) => this switch
    {
        { ArchivedAt: not null } => CouponStatus.Archived,
        { IsActive: false } => CouponStatus.Disabled,
        _ when EndsAt <= now => CouponStatus.Expired,
        _ when uses >= MostUses => CouponStatus.Exhausted,
        _ when now < StartsAt => CouponStatus.Scheduled,
        _ => CouponStatus.Active,
    };

    private static IReadOnlyList<int> Kept(bool isAsked, IReadOnlyCollection<int> ids) => isAsked ? [.. ids.Distinct().Order()] : [];

    private void TakeCode(string code)
    {
        Code = code;
        CodesCount = 1;
        _codes.Clear();
        _codes.Add(new CouponCode(code));
    }

    /// <summary>The terms have been checked.</summary>
    private void Apply(CouponTerms terms, DateTime now)
    {
        Name = terms.Name!.Trim();
        Title = Text(terms.TitleAr, terms.TitleEn, MaxTitleLength);
        Description = Text(terms.DescriptionAr, terms.DescriptionEn, MaxDescriptionLength);
        Type = terms.Type;
        Value = terms.Value;
        MaxDiscount = terms.MaxDiscount;
        MinSubtotal = terms.MinSubtotal;
        MinItems = terms.MinItems;
        StartsAt = terms.StartsAt;
        EndsAt = terms.EndsAt;
        UsageLimit = terms.UsageLimit;
        PerCustomerLimit = terms.PerCustomerLimit;
        FirstOrderOnly = terms.FirstOrderOnly;
        ExcludeSaleItems = terms.ExcludeSaleItems;
        Scope = terms.Scope;
        CategoryIds = Kept(terms.Scope is CouponScope.Categories, terms.CategoryIds);
        ProductIds = Kept(terms.Scope is CouponScope.Products, terms.ProductIds);
        ExcludedProductIds = Kept(isAsked: true, terms.ExcludedProductIds);
        IsActive = terms.IsActive;
        OnlyChosenCustomers = terms.OnlyChosenCustomers;
        ChooseCustomers(Kept(terms.OnlyChosenCustomers, terms.CustomerIds), now);

        static LocalizedText? Text(string? ar, string? en, int maxLength) =>
            string.IsNullOrWhiteSpace(ar) ? null : LocalizedText.Create(ar, en, maxLength).Value;
    }

    private void ChooseCustomers(IReadOnlyList<int> customerIds, DateTime now)
    {
        var added = customerIds.Except(_customers.Select(customer => customer.CustomerId)).ToList();
        if (_customers.RemoveAll(customer => !customerIds.Contains(customer.CustomerId)) + added.Count == 0)
        {
            return;
        }

        _customers.AddRange(added.Select(id => new CouponCustomer(id)));
        CustomersChangedAt = now;
    }
}
