namespace DarKhadija.Domain.Promotions;

/// <summary>What the dashboard shows of a coupon. Worked out by <see cref="Coupon.StatusAt"/> and never stored (012, FR-003).</summary>
public enum CouponStatus
{
    Active,
    Scheduled,
    Expired,

    /// <summary>Used as often as it can be.</summary>
    Exhausted,

    /// <summary>Switched off.</summary>
    Disabled,

    /// <summary>Deleted after it was used.</summary>
    Archived,
}
