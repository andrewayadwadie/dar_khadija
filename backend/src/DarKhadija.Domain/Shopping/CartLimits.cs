using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Shopping;

/// <summary>How much a bag and the favourites hold (009, FR-009).</summary>
public static class CartLimits
{
    public const int MaxLines = 30;

    public const int MaxFavorites = 200;

    /// <summary>
    /// Approves a line's new total. Over ten pieces is always the line limit, so that she is told the reason she
    /// can act on; below that the stock decides, and a refusal never says how many are left.
    /// </summary>
    public static Result CheckLine(ProductVariant variant, int threshold, int lineTotal) =>
        lineTotal > BagLineQuantity.MaxPerLine
            ? ShoppingErrors.LineFull
            : BagLineQuantity.Check(variant, threshold, lineTotal);

    /// <summary>The most pieces a line can hold now; 0 when the variant cannot be bought.</summary>
    public static int MostPieces(ProductVariant variant) =>
        BagLineQuantity.IsSellable(variant) ? Math.Min(variant.StockQuantity, BagLineQuantity.MaxPerLine) : 0;
}
