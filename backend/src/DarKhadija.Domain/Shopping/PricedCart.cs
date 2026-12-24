using DarKhadija.Domain.Catalog;

namespace DarKhadija.Domain.Shopping;

/// <summary>What the shop sells now for one line of a bag.</summary>
/// <param name="IsShown">Whether shoppers can see its product.</param>
/// <param name="Product">What coupons ask about its product (012).</param>
public sealed record CartOffer(ProductVariant Variant, decimal Price, bool IsShown, LineProduct? Product = null);

/// <summary>What decides whether a coupon counts for a line.</summary>
/// <param name="ParentCategoryId">Of a category inside another one.</param>
/// <param name="IsOnSale">It costs less than it used to.</param>
public sealed record LineProduct(int ProductId, int CategoryId, int? ParentCategoryId, bool IsOnSale);

/// <summary>A bag at current prices and stock.</summary>
/// <param name="Lines">Newest first.</param>
/// <param name="ItemsCount">The pieces of every line, also of those that cannot be bought until she removes them.</param>
/// <param name="Subtotal">Only what can be bought.</param>
public sealed record PricedCart(IReadOnlyList<PricedLine> Lines, int ItemsCount, decimal Subtotal);

/// <param name="UnitPrice">The current price, 0 when nothing is known about the variant any more.</param>
/// <param name="PreviousUnitPrice">The price she was last shown, when it is another one now.</param>
/// <param name="Quantity">What she can buy of it now, or what she asked for when she cannot buy it.</param>
/// <param name="PreviousQuantity">What she asked for, when fewer pieces are left.</param>
/// <param name="MaxQuantity">Where the stepper ends. It tells no stock beyond the low-stock count.</param>
/// <param name="IsAvailable">False when it can only be removed.</param>
/// <param name="Warnings">What changed since she was last shown the line.</param>
/// <param name="Product">Null for a line that can only be removed.</param>
public sealed record PricedLine(
    int VariantId, decimal UnitPrice, decimal? PreviousUnitPrice, int Quantity, int? PreviousQuantity, int MaxQuantity,
    decimal LineTotal, bool IsAvailable, IReadOnlyList<CartWarning> Warnings, LineProduct? Product = null);
