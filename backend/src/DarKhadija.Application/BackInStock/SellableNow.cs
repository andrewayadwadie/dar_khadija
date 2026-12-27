using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Shopping;
using DarKhadija.Domain.Catalog;

namespace DarKhadija.Application.BackInStock;

/// <summary>
/// What can be bought at this moment (016). A size comes back by its stock, by a published product, a category that is shown
/// again or a size that is switched on, and this one query covers all of them.
/// </summary>
internal static class SellableNow
{
    /// <summary>The same as <see cref="BagLineQuantity.IsSellable"/> of a product that shoppers see; a test compares them.</summary>
    public static IQueryable<int> VariantsSellableNow(this IAppDbContext db) => db.VariantsShoppersSee()
        .Where(row => row.Variant.IsActive && !row.Variant.IsRetired && row.Variant.StockQuantity > 0)
        .Select(row => row.Variant.Id);
}
