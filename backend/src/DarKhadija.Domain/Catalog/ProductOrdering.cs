using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Catalog;

/// <summary>
/// The two orders a Manager drags (FR-014, FR-015): products inside one category, and the best sellers from any
/// category. Each follows the shared rule: the new order names every product of the list once, or nothing moves.
/// </summary>
public static class ProductOrdering
{
    /// <summary>Puts every product of one category in the order of <paramref name="ids"/>, first place 1.</summary>
    public static Result InCategory(IReadOnlyCollection<Product> categoryProducts, IReadOnlyList<int> ids)
    {
        ArgumentNullException.ThrowIfNull(ids);
        return DisplayOrder.Apply(categoryProducts, [.. ids.Select((id, index) => new ItemPosition(id, index + 1))]);
    }

    /// <summary>Puts every best seller in the order of <paramref name="ids"/>, first place 1.</summary>
    public static Result BestSellers(IReadOnlyCollection<Product> bestSellers, IReadOnlyList<int> ids)
    {
        ArgumentNullException.ThrowIfNull(bestSellers);
        if (bestSellers.Any(product => !product.IsBestSeller) || !DisplayOrder.NamesEach(bestSellers.Select(product => product.Id), ids))
        {
            return DisplayOrder.OutOfDate;
        }

        var byId = bestSellers.ToDictionary(product => product.Id);
        for (var index = 0; index < ids.Count; index++)
        {
            byId[ids[index]].PlaceAmongBestSellers(index + 1);
        }

        return Result.Success();
    }

    /// <summary>The place of a newly flagged product: after every best seller.</summary>
    public static int NextBestSellerPlace(int? lastPlace) => (lastPlace ?? 0) + 1;
}
