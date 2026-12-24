using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Shopping;

/// <summary>What delivery to the chosen governorate costs her and how long it takes.</summary>
public sealed record CheckoutShipping(decimal Fee, int DeliveryDaysMin, int DeliveryDaysMax)
{
    public bool IsFree => Fee == 0;
}

/// <summary>The code in her bag and what it does for this order (012).</summary>
/// <param name="Coupon">Null when no coupon has the code any more, so never while it is applied.</param>
public sealed record QuotedCoupon(string Code, Coupon? Coupon, CouponResult Result);

/// <summary>
/// The only place that adds up an order (011, FR-004). The checkout page shows it, and placing an order makes it
/// again from the database.
/// </summary>
/// <param name="Lines">What can be bought, and so is ordered.</param>
/// <param name="LeftOut">What cannot be bought now. It stays in the bag.</param>
/// <param name="ItemsCount">The pieces of <paramref name="Lines"/>.</param>
/// <param name="Shipping">Null until she has chosen a governorate, and when there is nothing to deliver.</param>
/// <param name="Subtotal">Before the discount.</param>
/// <param name="Total">With shipping and less the discount, so null without shipping.</param>
/// <param name="FreeShipping">
/// How far the bag is from free delivery, before the discount. Null when no order ships free.
/// </param>
/// <param name="Coupon">Null when her bag has no code. One that waits is here with its reason and costs nothing.</param>
/// <param name="ShippingDiscount">The fee she does not pay because of a free-shipping coupon.</param>
public sealed record CheckoutQuote(
    IReadOnlyList<PricedLine> Lines, IReadOnlyList<PricedLine> LeftOut, int ItemsCount, decimal Subtotal,
    CheckoutShipping? Shipping, decimal? Total, FreeShippingProgress? FreeShipping, QuotedCoupon? Coupon = null,
    decimal ShippingDiscount = 0)
{
    /// <summary>What the coupon takes off the lines.</summary>
    public decimal Discount => Coupon?.Result.Discount ?? 0;

    /// <summary>Refused when the shop does not deliver to the governorate.</summary>
    /// <param name="coupon">The code in her bag, counted at the same moment.</param>
    public static Result<CheckoutQuote> For(
        PricedCart cart, Governorate? governorate, Money? freeShippingThreshold, CouponCheck? coupon = null)
    {
        ArgumentNullException.ThrowIfNull(cart);
        var available = cart.Lines.ToLookup(line => line.IsAvailable);
        List<PricedLine> lines = [.. available[true]];
        var quote = new CheckoutQuote(
            lines, [.. available[false]], lines.Sum(line => line.Quantity), cart.Subtotal, Shipping: null, Total: null,
            FreeShippingProgress.For(cart.Subtotal, freeShippingThreshold));
        if (governorate is null || lines.Count == 0)
        {
            // As in the bag: which governorate costs nothing is not known yet.
            return quote with { Coupon = Judge(coupon, cart, Governorate.ReachesFreeShipping(cart.Subtotal, freeShippingThreshold)) };
        }

        var fee = governorate.ShippingFor(Money.Create(cart.Subtotal).Value, freeShippingThreshold);
        if (fee.IsFailure)
        {
            return fee.Error;
        }

        var judged = Judge(coupon, cart, isDeliveryFree: fee.Value.Amount == 0);
        var waived = judged is { Result.WaivesShipping: true } ? fee.Value.Amount : 0;

        // An active governorate always has its days.
        var shipping = new CheckoutShipping(
            fee.Value.Amount - waived, governorate.DeliveryDaysMin.GetValueOrDefault(), governorate.DeliveryDaysMax.GetValueOrDefault());
        quote = quote with { Shipping = shipping, Coupon = judged, ShippingDiscount = waived };
        return quote with { Total = quote.Subtotal - quote.Discount + shipping.Fee };
    }

    private static QuotedCoupon? Judge(CouponCheck? check, PricedCart cart, bool isDeliveryFree) =>
        check is null ? null : new QuotedCoupon(check.Code, check.Coupon, check.Judge(cart, isDeliveryFree));

    /// <summary>Whether so much may be paid on delivery (FR-011). Without a total there is nothing to compare yet.</summary>
    /// <param name="maximum">The Owner's setting, null for none.</param>
    public Result CheckMaximum(Money? maximum) =>
        maximum is not null && Total > maximum.Amount ? OrderErrors.CodLimitExceeded : Result.Success();
}
