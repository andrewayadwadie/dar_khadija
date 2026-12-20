namespace DarKhadija.Domain.Catalog;

public enum ProductBadge
{
    SoldOut,
    Sale,
    LowStock,
    New,
    BestSeller,
}

public readonly record struct VariantStock(int Id, int Quantity, bool IsActive, bool IsRetired);

/// <summary>Badges in display order and the availability behind them. Today is the store's Cairo date.</summary>
public sealed record ProductBadges(
    IReadOnlyList<ProductBadge> Badges, int? DiscountPercent, bool InStock, bool HasVariants, int? DefaultVariantId)
{
    public static ProductBadges For(
        decimal price, decimal? compareAtPrice, DateOnly? newUntil, DateOnly today, bool isBestSeller,
        int lowStockThreshold, IReadOnlyList<VariantStock> variants)
    {
        ArgumentNullException.ThrowIfNull(variants);
        var sellable = variants.Where(variant => variant.IsActive && !variant.IsRetired).ToList();
        var inStock = sellable.Any(variant => variant.Quantity > 0);
        var badges = new List<ProductBadge>();
        int? discount = null;
        if (!inStock)
        {
            badges.Add(ProductBadge.SoldOut);
        }

        if (compareAtPrice is { } oldPrice && oldPrice > price)
        {
            badges.Add(ProductBadge.Sale);
            discount = (int)decimal.Floor((oldPrice - price) * 100 / oldPrice);
        }

        if (inStock && sellable.All(variant => variant.Quantity < lowStockThreshold))
        {
            badges.Add(ProductBadge.LowStock);
        }

        if (newUntil >= today)
        {
            badges.Add(ProductBadge.New);
        }

        if (isBestSeller)
        {
            badges.Add(ProductBadge.BestSeller);
        }

        return new ProductBadges(badges, discount, inStock, sellable.Count > 1, sellable.Count == 1 ? sellable[0].Id : null);
    }
}
