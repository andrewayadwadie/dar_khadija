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

/// <summary>
/// At most two badges in priority order (Sold out, Sale, Low stock, New, Best seller) and the availability behind them.
/// Low stock fires when the total of sellable stock is above 0 and below the threshold; <see cref="LowStockLeft"/> is
/// that total, the only stock number a shopper may see. Today is the store's Cairo date.
/// </summary>
public sealed record ProductBadges(
    IReadOnlyList<ProductBadge> Badges, int? DiscountPercent, int? LowStockLeft, bool InStock, bool HasVariants,
    int? DefaultVariantId)
{
    public const int MaxBadges = 2;

    public static ProductBadges For(
        decimal price, decimal? compareAtPrice, DateOnly? newUntil, DateOnly today, bool isBestSeller,
        int lowStockThreshold, IReadOnlyList<VariantStock> variants)
    {
        ArgumentNullException.ThrowIfNull(variants);
        var sellable = variants.Where(variant => variant.IsActive && !variant.IsRetired && variant.Quantity > 0).ToList();
        var inStock = sellable.Count > 0;
        var total = sellable.Sum(variant => variant.Quantity);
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

        int? lowStockLeft = null;
        if (inStock && total < lowStockThreshold)
        {
            badges.Add(ProductBadge.LowStock);
            lowStockLeft = total;
        }

        if (newUntil >= today)
        {
            badges.Add(ProductBadge.New);
        }

        if (isBestSeller)
        {
            badges.Add(ProductBadge.BestSeller);
        }

        // Badges are added in priority order, so the first two are the ones shown. Low stock never follows two others.
        return new ProductBadges([.. badges.Take(MaxBadges)], discount, lowStockLeft, inStock, sellable.Count > 1,
            sellable.Count == 1 ? sellable[0].Id : null);
    }
}
