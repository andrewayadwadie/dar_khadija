namespace DarKhadija.Domain.Common;

/// <summary>Something an admin puts in order by dragging. The first place is 1.</summary>
public interface IOrdered
{
    int DisplayOrder { get; }

    void MoveTo(int position);
}

/// <summary>Where one item should be. Only the order of the numbers matters, not their size.</summary>
public sealed record ItemPosition(int Id, int DisplayOrder);

/// <summary>The one rule for every list that can be reordered.</summary>
public static class DisplayOrder
{
    /// <summary>Also for lists with their own rules, such as the category tree.</summary>
    public static readonly Error OutOfDate = new(
        "ORDER_OUT_OF_DATE", "The list has changed, or the order does not name every item once.", ErrorType.Conflict);

    /// <summary>Moves every item, or none when <paramref name="positions"/> is not exactly the same set.</summary>
    public static Result Apply<T>(IReadOnlyCollection<T> items, IReadOnlyCollection<ItemPosition> positions)
        where T : Entity<int>, IOrdered
    {
        ArgumentNullException.ThrowIfNull(items);
        ArgumentNullException.ThrowIfNull(positions);

        var byId = items.ToDictionary(item => item.Id);
        if (positions.Select(position => position.DisplayOrder).Distinct().Count() != positions.Count
            || !NamesEach(byId.Keys, [.. positions.Select(position => position.Id)]))
        {
            return OutOfDate;
        }

        var place = 0;
        foreach (var position in positions.OrderBy(position => position.DisplayOrder))
        {
            byId[position.Id].MoveTo(++place);
        }

        return Result.Success();
    }

    /// <summary>True when <paramref name="ids"/> names every one of <paramref name="itemIds"/> exactly once.</summary>
    public static bool NamesEach(IEnumerable<int> itemIds, IReadOnlyCollection<int> ids)
    {
        ArgumentNullException.ThrowIfNull(ids);
        var items = itemIds.ToHashSet();
        return ids.Count == items.Count && ids.Distinct().Count() == ids.Count && items.SetEquals(ids);
    }

    /// <summary>The place of a new item: after all others.</summary>
    public static int Next<T>(IReadOnlyCollection<T> items)
        where T : IOrdered =>
        items.Count == 0 ? 1 : items.Max(item => item.DisplayOrder) + 1;
}
