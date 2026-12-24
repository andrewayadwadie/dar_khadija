using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Shopping;

/// <summary>A customer's bag, the same on all her devices. She gets one with her first line.</summary>
public sealed class Cart(int customerId, DateTime updatedAt) : Entity<int>
{
    public int CustomerId { get; private set; } = customerId;

    /// <summary>When a line last changed.</summary>
    public DateTime UpdatedAt { get; private set; } = updatedAt;

    /// <summary>The coupon code she applied (012). Judged again whenever the bag is read, and never removed by a read.</summary>
    public string? CouponCode { get; private set; }

    public void Changed(DateTime now) => UpdatedAt = now;

    public void UseCoupon(string? code) => CouponCode = code;
}
