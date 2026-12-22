using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Catalog;

/// <summary>
/// How many pieces of one variant a shopper may hold in one bag line (007, FR-002a). The limit is the
/// low-stock count for a low variant and <see cref="MaxPerLine"/> otherwise, and never more than either.
/// The bag (009) checks it on every write; checkout (011) checks again.
/// </summary>
public static class BagLineQuantity
{
    /// <summary>The quantity stepper's end for a variant with plenty of stock.</summary>
    public const int MaxPerLine = 10;

    /// <summary>With a low-stock setting above ten, a low variant can have more pieces than a line may hold.</summary>
    public static int Limit(ProductVariant variant, int threshold) =>
        Math.Min(variant.LowStockCount(threshold) ?? MaxPerLine, MaxPerLine);

    public static bool IsSellable(ProductVariant variant) =>
        variant.IsActive && !variant.IsRetired && variant.StockQuantity > 0;

    /// <summary>Approves <paramref name="lineTotal"/>, the line's quantity after the add, or refuses it with no count.</summary>
    public static Result Check(ProductVariant variant, int threshold, int lineTotal)
    {
        if (lineTotal < 1)
        {
            return CatalogErrors.Invalid("lineQuantity", "Ask for at least one piece.");
        }

        return IsSellable(variant) && lineTotal <= variant.StockQuantity && lineTotal <= Limit(variant, threshold)
            ? Result.Success()
            : CatalogErrors.OutOfStock;
    }
}
