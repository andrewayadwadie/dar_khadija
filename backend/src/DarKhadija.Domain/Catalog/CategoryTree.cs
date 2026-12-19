using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Catalog;

/// <summary>Where one category should be: under which parent (none for the top), and in what order there.</summary>
public sealed record CategoryPosition(int Id, int? ParentId, int DisplayOrder);

/// <summary>Arranging the whole tree at once, as the dashboard does after a drag (FR-002).</summary>
public static class CategoryTree
{
    /// <summary>
    /// Moves every category, or none: the positions must name each one once, with no repeated place under the
    /// same parent, and leave the tree two levels deep. Places are rewritten 1..n under each parent.
    /// </summary>
    public static Result Arrange(IReadOnlyCollection<Category> categories, IReadOnlyCollection<CategoryPosition> positions)
    {
        ArgumentNullException.ThrowIfNull(categories);
        ArgumentNullException.ThrowIfNull(positions);

        var byId = categories.ToDictionary(category => category.Id);
        if (positions.Count != byId.Count
            || !byId.Keys.ToHashSet().SetEquals(positions.Select(position => position.Id))
            || positions.GroupBy(position => (position.ParentId, position.DisplayOrder)).Any(same => same.Count() > 1))
        {
            return DisplayOrder.OutOfDate;
        }

        var parentOf = positions.ToDictionary(position => position.Id, position => position.ParentId);
        foreach (var position in positions)
        {
            if (position.ParentId is not { } parentId)
            {
                continue;
            }

            if (parentId == position.Id)
            {
                return CatalogErrors.Invalid("parentId", "A category cannot be inside itself.");
            }

            if (!parentOf.TryGetValue(parentId, out var grandparent))
            {
                return DisplayOrder.OutOfDate;
            }

            // Under a child, or a parent of others put under someone: either way a third level.
            if (grandparent is not null || parentOf.ContainsValue(position.Id))
            {
                return CatalogErrors.CategoryDepthExceeded;
            }
        }

        foreach (var siblings in positions.GroupBy(position => position.ParentId))
        {
            var place = 0;
            foreach (var position in siblings.OrderBy(position => position.DisplayOrder))
            {
                var category = byId[position.Id];
                category.PlaceUnder(siblings.Key);
                category.MoveTo(++place);
            }
        }

        return Result.Success();
    }
}
