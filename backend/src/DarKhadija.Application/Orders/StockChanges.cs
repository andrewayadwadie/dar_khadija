using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders;

/// <summary>
/// The only place where an order moves stock (011, FR-005, FR-007). Each answers with the tags of the products whose
/// change shoppers can see. Orders lower the stock all day long, so from 40 pieces to 39 no cached page is cleared.
/// </summary>
internal static class StockChanges
{
    /// <summary>Takes the pieces of a new order, whose quote was made from the same held variants.</summary>
    /// <param name="held">The variants of the order, locked until the transaction ends (<see cref="IVariantLock"/>).</param>
    /// <param name="lowStockThreshold">The shop's setting.</param>
    public static IReadOnlyCollection<string> Take(Order order, IEnumerable<ProductVariant> held, int lowStockThreshold) =>
        Move(order, order.Items, item => -item.Quantity, StockReason.Order, adminUserId: null, held, lowStockThreshold);

    /// <summary>
    /// Puts pieces back: every line of a cancelled order, or the returned lines that can be sold again. Also when the
    /// product was archived or deleted since. The caller holds the order.
    /// </summary>
    /// <param name="adminUserId">Null when she cancelled it herself.</param>
    public static async Task<IReadOnlyCollection<string>> PutBackAsync(
        IAppDbContext db, IVariantLock variants, Order order, IReadOnlyCollection<OrderItem> items, StockReason reason, int? adminUserId,
        CancellationToken cancellationToken)
    {
        var threshold = await db.SiteSettings.Select(settings => settings.LowStockThreshold).SingleAsync(cancellationToken);
        var held = await variants.LockAsync([.. items.Select(item => item.VariantId)], cancellationToken);
        return Move(order, items, item => item.Quantity, reason, adminUserId, held, threshold);
    }

    private static HashSet<string> Move(
        Order order, IEnumerable<OrderItem> items, Func<OrderItem, int> change, StockReason reason, int? adminUserId,
        IEnumerable<ProductVariant> held, int lowStockThreshold)
    {
        var variants = held.ToDictionary(variant => variant.Id);
        HashSet<string> tags = [];
        foreach (var item in items)
        {
            var variant = variants[item.VariantId];
            var before = variant.ShownStock(lowStockThreshold);
            var moved = variant.AdjustStock(change(item), reason, adminUserId, orderId: order.Id);
            if (moved.IsFailure)
            {
                throw new InvalidOperationException($"The stock of variant {item.VariantId} was not held: {moved.Error.Code}.");
            }

            if (variant.ShownStock(lowStockThreshold) != before)
            {
                tags.UnionWith(ProductTags.Of(variant.ProductId));
            }
        }

        return tags;
    }
}
