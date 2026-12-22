using DarKhadija.Domain.Catalog;

namespace DarKhadija.Domain.Shopping;

/// <summary>What the shop sells now for one line of a bag.</summary>
/// <param name="IsShown">Whether shoppers can see its product.</param>
public sealed record CartOffer(ProductVariant Variant, decimal Price, bool IsShown);

/// <summary>A bag at current prices and stock.</summary>
/// <param name="Lines">Newest first.</param>
/// <param name="ItemsCount">The pieces of every line, also of those that cannot be bought until she removes them.</param>
/// <param name="Subtotal">Only what can be bought.</param>
public sealed record PricedCart(IReadOnlyList<PricedLine> Lines, int ItemsCount, decimal Subtotal);

/// <param name="UnitPrice">The current price, 0 when nothing is known about the variant any more.</param>
/// <param name="Quantity">What she can buy of it now, or what she asked for when she cannot buy it.</param>
/// <param name="MaxQuantity">Where the stepper ends. It tells no stock beyond the low-stock count.</param>
/// <param name="IsAvailable">False when it can only be removed.</param>
public sealed record PricedLine(
    int VariantId, decimal UnitPrice, int Quantity, int MaxQuantity, decimal LineTotal, bool IsAvailable);
