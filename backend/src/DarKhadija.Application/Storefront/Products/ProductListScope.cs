using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

/// <summary>
/// The categories one category page lists (006 FR-001): the category itself, then its visible children in
/// their dashboard order. Categories are at most two levels deep, so a child has no children to add.
/// </summary>
public sealed record ProductListScope(int CategoryId, IReadOnlyList<int> ChildIds)
{
    public IReadOnlyList<int> CategoryIds => [CategoryId, .. ChildIds];

    /// <summary>Null when no visible category has this slug.</summary>
    internal static async Task<ProductListScope?> FindAsync(IAppDbContext db, Slug slug, CancellationToken cancellationToken)
    {
        var visible = db.Categories.AsNoTracking().VisibleToShoppers();
        var found = await visible.Where(category => category.Slug == slug)
            .Select(category => new
            {
                category.Id,
                Children = visible.Where(child => child.ParentId == category.Id)
                    .OrderBy(child => child.DisplayOrder).ThenBy(child => child.Id)
                    .Select(child => child.Id).ToList(),
            })
            .SingleOrDefaultAsync(cancellationToken);
        return found is null ? null : new ProductListScope(found.Id, found.Children);
    }
}
