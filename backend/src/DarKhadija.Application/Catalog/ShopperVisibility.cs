using DarKhadija.Domain.Catalog;

namespace DarKhadija.Application.Catalog;

/// <summary>
/// What shoppers may see (FR-001a), for the storefront reads of 005-008: an Active product whose category,
/// and that category's parent, are active and not deleted. Deleted products and categories are already left
/// out by the soft-delete filter.
/// </summary>
public static class ShopperVisibility
{
    public static IQueryable<Product> VisibleToShoppers(this IQueryable<Product> products, IQueryable<Category> categories)
    {
        ArgumentNullException.ThrowIfNull(products);
        ArgumentNullException.ThrowIfNull(categories);
        var visible = categories.VisibleToShoppers();
        return products.Where(product =>
            product.Status == ProductStatus.Active && visible.Any(category => category.Id == product.CategoryId));
    }

    /// <summary>An active category whose parent, when it has one, is active too.</summary>
    public static IQueryable<Category> VisibleToShoppers(this IQueryable<Category> categories)
    {
        ArgumentNullException.ThrowIfNull(categories);
        return categories.Where(category => category.IsActive
            && (category.ParentId == null || categories.Any(parent => parent.Id == category.ParentId && parent.IsActive)));
    }
}
