using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Orders;

/// <summary>What the shop sells under a variant at the moment of the order, for <see cref="OrderItem"/> to keep.</summary>
/// <param name="ImageUrl">The picture she saw in her bag, if the product has one.</param>
/// <param name="CostPrice">What one piece costs the shop, if that is known.</param>
public sealed record OrderedProduct(
    int ProductId, string Sku, LocalizedText Name, LocalizedText? ColorName, string? SizeCode, string? ImageUrl, decimal? CompareAtPrice,
    decimal? CostPrice);

/// <summary>One line of an order as it was ordered. Renaming, repricing or deleting the product later changes nothing here.</summary>
public sealed class OrderItem : Entity<int>
{
    private OrderItem()
    {
    }

    /// <param name="discount">Its share of the order's.</param>
    internal OrderItem(PricedLine line, OrderedProduct product, decimal discount)
    {
        ProductId = product.ProductId;
        VariantId = line.VariantId;
        Sku = product.Sku;
        ProductName = product.Name;
        ColorNameAr = product.ColorName?.Ar;
        ColorNameEn = product.ColorName?.En;
        SizeCode = product.SizeCode;
        ImageUrl = product.ImageUrl;
        UnitPrice = line.UnitPrice;
        CompareAtPrice = product.CompareAtPrice;
        CostPrice = product.CostPrice;
        Quantity = line.Quantity;
        LineTotal = line.LineTotal;
        Discount = discount;
    }

    public int OrderId { get; private set; }

    public int ProductId { get; private set; }

    public int VariantId { get; private set; }

    public string Sku { get; private set; } = null!;

    public LocalizedText ProductName { get; private set; } = null!;

    /// <summary>Both names or neither.</summary>
    public string? ColorNameAr { get; private set; }

    public string? ColorNameEn { get; private set; }

    public string? SizeCode { get; private set; }

    /// <summary>The address of the product's picture, whose files stay as long as this line has it.</summary>
    public string? ImageUrl { get; private set; }

    public decimal UnitPrice { get; private set; }

    public decimal? CompareAtPrice { get; private set; }

    /// <summary>
    /// What one piece cost the shop when it was ordered, or null when that was not known (015, FR-008). For a report on
    /// profit one day: no answer, file or audit entry has it.
    /// </summary>
    [NotAudited]
    public decimal? CostPrice { get; private set; }

    public int Quantity { get; private set; }

    /// <summary>Before the discount.</summary>
    public decimal LineTotal { get; private set; }

    /// <summary>Its share of the order's discount (012). Never more than <see cref="LineTotal"/>.</summary>
    public decimal Discount { get; private set; }

    /// <summary>A line comes back whole, and once (FR-007a).</summary>
    public DateTime? ReturnedAt { get; private set; }

    /// <summary>Whether its pieces went back into stock when it was returned.</summary>
    public bool Restocked { get; private set; }

    internal void Return(bool restock, DateTime now)
    {
        ReturnedAt = now;
        Restocked = restock;
    }
}
