namespace DarKhadija.Domain.Promotions;

/// <summary>Which products a coupon counts for, besides the ones it leaves out.</summary>
public enum CouponScope : byte
{
    All = 1,

    /// <summary>The chosen categories with their children, also children added later.</summary>
    Categories = 2,
    Products = 3,
}
