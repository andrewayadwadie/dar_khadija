using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Shopping;

/// <summary>What delivery to the chosen governorate costs and how long it takes.</summary>
public sealed record CheckoutShipping(decimal Fee, int DeliveryDaysMin, int DeliveryDaysMax)
{
    public bool IsFree => Fee == 0;
}

/// <summary>
/// The only place that adds up an order (011, FR-004). The checkout page shows it, and placing an order makes it
/// again from the database. Discounts (012) come in here.
/// </summary>
/// <param name="Lines">What can be bought, and so is ordered.</param>
/// <param name="LeftOut">What cannot be bought now. It stays in the bag.</param>
/// <param name="ItemsCount">The pieces of <paramref name="Lines"/>.</param>
/// <param name="Shipping">Null until she has chosen a governorate, and when there is nothing to deliver.</param>
/// <param name="Total">With shipping, so null without it.</param>
/// <param name="FreeShipping">How far the bag is from free delivery. Null when no order ships free.</param>
public sealed record CheckoutQuote(
    IReadOnlyList<PricedLine> Lines, IReadOnlyList<PricedLine> LeftOut, int ItemsCount, decimal Subtotal,
    CheckoutShipping? Shipping, decimal? Total, FreeShippingProgress? FreeShipping)
{
    /// <summary>Refused when the shop does not deliver to the governorate.</summary>
    public static Result<CheckoutQuote> For(PricedCart cart, Governorate? governorate, Money? freeShippingThreshold)
    {
        ArgumentNullException.ThrowIfNull(cart);
        var available = cart.Lines.ToLookup(line => line.IsAvailable);
        List<PricedLine> lines = [.. available[true]];
        var quote = new CheckoutQuote(
            lines, [.. available[false]], lines.Sum(line => line.Quantity), cart.Subtotal, Shipping: null, Total: null,
            FreeShippingProgress.For(cart.Subtotal, freeShippingThreshold));
        if (governorate is null || lines.Count == 0)
        {
            return quote;
        }

        var fee = governorate.ShippingFor(Money.Create(cart.Subtotal).Value, freeShippingThreshold);
        if (fee.IsFailure)
        {
            return fee.Error;
        }

        // An active governorate always has its days.
        var shipping = new CheckoutShipping(
            fee.Value.Amount, governorate.DeliveryDaysMin.GetValueOrDefault(), governorate.DeliveryDaysMax.GetValueOrDefault());
        return quote with { Shipping = shipping, Total = cart.Subtotal + shipping.Fee };
    }

    /// <summary>Whether so much may be paid on delivery (FR-011). Without a total there is nothing to compare yet.</summary>
    /// <param name="maximum">The Owner's setting, null for none.</param>
    public Result CheckMaximum(Money? maximum) =>
        maximum is not null && Total > maximum.Amount ? OrderErrors.CodLimitExceeded : Result.Success();
}
