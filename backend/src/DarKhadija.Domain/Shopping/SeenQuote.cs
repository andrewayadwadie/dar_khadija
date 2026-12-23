using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Domain.Shopping;

/// <summary>What the bag or the checkout showed on a line. The price is only compared with the current one, never charged.</summary>
public sealed record SeenLine(int VariantId, int Quantity, decimal UnitPrice);

/// <summary>
/// What the checkout page showed when she confirmed, as her browser sends it. It is only compared with the current
/// quote and never charged, so sending something else can only get the order refused (011, FR-005).
/// </summary>
public sealed record SeenQuote(IReadOnlyList<SeenLine> Lines, decimal ShippingFee, decimal Total)
{
    /// <summary>
    /// Succeeds when everything is as she saw it. Otherwise the first of: pieces that are gone, nothing to buy,
    /// another bag, another price. Prices are compared one by one, since two changes can add up to the same total.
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

        return Lines.All(seen => current[seen.VariantId].UnitPrice == seen.UnitPrice)
            && ShippingFee == now.Shipping?.Fee && Total == now.Total
                ? Result.Success()
                : OrderErrors.PriceChanged;
    }
}
