namespace DarKhadija.Domain.Promotions;

/// <summary>Everything an admin decides about a coupon besides its code (012, FR-002). <see cref="Coupon"/> checks it.</summary>
public sealed record CouponTerms
{
    /// <summary>For the staff.</summary>
    public string? Name { get; init; }

    /// <summary>What she reads next to the code. In both languages or in neither, like the description.</summary>
    public string? TitleAr { get; init; }

    public string? TitleEn { get; init; }

    public string? DescriptionAr { get; init; }

    public string? DescriptionEn { get; init; }

    public CouponType Type { get; init; }

    /// <summary>A whole percentage or whole pounds. Free shipping has none.</summary>
    public decimal? Value { get; init; }

    /// <summary>The most a percentage takes off.</summary>
    public decimal? MaxDiscount { get; init; }

    /// <summary>What the whole bag costs at least, before the discount.</summary>
    public decimal? MinSubtotal { get; init; }

    /// <summary>How many pieces the whole bag has at least.</summary>
    public int? MinItems { get; init; }

    public DateTime StartsAt { get; init; }

    /// <summary>From then on it no longer works. Null for no end.</summary>
    public DateTime? EndsAt { get; init; }

    /// <summary>How many orders may have it. Null for any number, and always for a batch.</summary>
    public int? UsageLimit { get; init; }

    /// <summary>How many orders of one customer may have it, over all codes of a batch. Null for any number.</summary>
    public int? PerCustomerLimit { get; init; }

    public bool FirstOrderOnly { get; init; }

    public bool ExcludeSaleItems { get; init; }

    public CouponScope Scope { get; init; }

    /// <summary>Kept only when <see cref="Scope"/> asks for it, like the products.</summary>
    public IReadOnlyCollection<int> CategoryIds { get; init; } = [];

    public IReadOnlyCollection<int> ProductIds { get; init; } = [];

    public IReadOnlyCollection<int> ExcludedProductIds { get; init; } = [];

    public bool OnlyChosenCustomers { get; init; }

    /// <summary>Kept only with <see cref="OnlyChosenCustomers"/>.</summary>
    public IReadOnlyCollection<int> CustomerIds { get; init; } = [];

    public bool IsActive { get; init; }
}
