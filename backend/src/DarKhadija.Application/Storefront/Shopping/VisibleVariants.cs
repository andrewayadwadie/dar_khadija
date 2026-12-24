using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>A variant with its product's current price and place in the shop. Variants have no price of their own.</summary>
internal sealed class PricedVariant
{
    public required ProductVariant Variant { get; init; }

    public required Money Price { get; init; }

    public Money? CompareAtPrice { get; init; }

    public int CategoryId { get; init; }

    public int? ParentCategoryId { get; init; }

    public LineProduct Product => new(Variant.ProductId, CategoryId, ParentCategoryId, IsOnSale: CompareAtPrice > Price);
}

internal static class VisibleVariants
{
    /// <summary>
    /// The variants of products shoppers can see, straight from the database and never from a cache. The ones that
    /// are off, retired or sold out are included: the bag's rules decide about those.
    /// </summary>
    public static IQueryable<PricedVariant> VariantsShoppersSee(this IAppDbContext db) =>
        from product in db.Products.AsNoTracking().VisibleToShoppers(db.Categories)
        join category in db.Categories on product.CategoryId equals category.Id
        from variant in product.Variants
        select new PricedVariant
        {
            Variant = variant,
            Price = product.Price,
            CompareAtPrice = product.CompareAtPrice,
            CategoryId = category.Id,
            ParentCategoryId = category.ParentId,
        };
}
