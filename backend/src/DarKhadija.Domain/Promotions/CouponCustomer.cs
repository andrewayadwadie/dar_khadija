namespace DarKhadija.Domain.Promotions;

/// <summary>A customer that a coupon is for. The row goes with her account.</summary>
public sealed class CouponCustomer
{
    private CouponCustomer()
    {
    }

    internal CouponCustomer(int customerId) => CustomerId = customerId;

    public int CouponId { get; private set; }

    public int CustomerId { get; private set; }
}
