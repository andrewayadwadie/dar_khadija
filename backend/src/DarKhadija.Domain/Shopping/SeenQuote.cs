using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;

namespace DarKhadija.Domain.Shopping;

/// <summary>What the bag or the checkout showed on a line. The price is only compared with the current one, never charged.</summary>
public sealed record SeenLine(int VariantId, int Quantity, decimal UnitPrice);

/// <summary>
/// What the checkout page showed when she confirmed, as her browser sends it. It is only compared with the current
/// quote and never charged, so sending something else can only get the order refused (011, FR-005).
/// </summary>
/// <param name="CouponCode">Only when the coupon was applied. While it waited she saw no discount.</param>
public sealed record SeenQuote(
    IReadOnlyList<SeenLine> Lines, decimal Discount, decimal ShippingFee, decimal Total, string? CouponCode = null)
{
    /// <summary>
    /// Succeeds when everything is as she saw it. Otherwise the first of: pieces that are gone, nothing to buy,
    /// another bag, another price of a piece, another discount, another fee or total. They are compared one by one,
    /// since two changes can add up to the same total.
    /// </summary>
    public Result Compare(CheckoutQuote now)
    {
        ArgumentNullException.ThrowIfNull(now);
        var current = now.Lines.ToDictionary(line => line.VariantId);
        var leftOut = now.LeftOut.Select(line => line.VariantId).ToHashSet();
        if (Lines.Any(seen => leftOut.Contains(seen.VariantId)
            || (current.TryGetValue(seen.VariantId, out var line) && line.PreviousQuantity is not null && line.Quantity < seen.Quantity)))
        {
            return CatalogErrors.OutOfStock;
        }

        if (current.Count == 0)
        {
            return OrderErrors.CartEmpty;
        }

        var isSameBag = Lines.Count == current.Count && Lines.DistinctBy(seen => seen.VariantId).Count() == Lines.Count
            && Lines.All(seen => current.TryGetValue(seen.VariantId, out var line) && line.Quantity == seen.Quantity);
        if (!isSameBag)
        {
            return OrderErrors.BagChanged;
        }

        if (!Lines.All(seen => current[seen.VariantId].UnitPrice == seen.UnitPrice))
        {
            return OrderErrors.PriceChanged;
        }

        var coupon = CompareCoupon(now);
        if (coupon.IsFailure)
        {
            return coupon;
        }

        return ShippingFee == now.Shipping?.Fee && Total == now.Total ? Result.Success() : OrderErrors.PriceChanged;
    }

    /// <summary>The coupon she saw may have ended meanwhile, and then she is told why (012, FR-013).</summary>
    private Result CompareCoupon(CheckoutQuote now)
    {
        if (now.Coupon is { Result.Problem: { } problem } waiting && waiting.Code == CouponCode)
        {
            return CouponErrors.For(problem, waiting.Result.Remaining);
        }

        var applied = now.Coupon is { Result.IsApplied: true } coupon ? coupon.Code : null;
        return CouponCode == applied && Discount == now.Discount ? Result.Success() : CouponErrors.Changed;
    }
}
