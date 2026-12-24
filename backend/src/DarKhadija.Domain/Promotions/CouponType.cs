namespace DarKhadija.Domain.Promotions;

/// <summary>What a coupon gives (012, FR-002).</summary>
public enum CouponType : byte
{
    Percentage = 1,

    /// <summary>Whole pounds.</summary>
    FixedAmount = 2,

    /// <summary>She does not pay for the delivery, and full price for everything else.</summary>
    FreeShipping = 3,
}
