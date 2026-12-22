using DarKhadija.Domain.Catalog;

namespace DarKhadija.Domain.Shopping;

/// <summary>
/// The only place that works out what a bag costs (009, FR-004). Checkout (011) and coupons (012) build on it.
/// Nothing is saved, and the price she saw before is never used.
/// </summary>
public static class CartPricing
{
    /// <param name="offers">By variant id. A line without one can only be removed.</param>
    /// <param name="threshold">The shop's low-stock setting.</param>
    public static PricedCart Price(
        IEnumerable<CartLine> lines, IReadOnlyDictionary<int, CartOffer> offers, int threshold)
    {
        ArgumentNullException.ThrowIfNull(lines);
        ArgumentNullException.ThrowIfNull(offers);
        List<PricedLine> priced = [.. lines
            .OrderByDescending(line => line.AddedAt).ThenByDescending(line => line.VariantId)
            .Select(line => Price(line, offers.GetValueOrDefault(line.VariantId), threshold))];
        return new PricedCart(priced, priced.Sum(line => line.Quantity), priced.Sum(line => line.LineTotal));
    }

    private static PricedLine Price(CartLine line, CartOffer? offer, int threshold)
    {
        if (offer is not { IsShown: true } || !BagLineQuantity.IsSellable(offer.Variant))
        {
            return new PricedLine(line.VariantId, offer?.Price ?? 0, line.Quantity, 0, 0, IsAvailable: false);
        }

        var quantity = Math.Min(line.Quantity, CartLimits.MostPieces(offer.Variant));
        return new PricedLine(
            line.VariantId, offer.Price, quantity, BagLineQuantity.Limit(offer.Variant, threshold), offer.Price * quantity, IsAvailable: true);
    }
}
