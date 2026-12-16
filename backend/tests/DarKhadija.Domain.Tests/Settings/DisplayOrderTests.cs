using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Tests.Settings;

public class DisplayOrderTests
{
    private readonly Item[] _items = [new(1, 1), new(2, 2), new(3, 3)];

    [Fact]
    public void Every_item_gets_its_new_place_without_gaps()
    {
        Assert.True(DisplayOrder.Apply(_items, [new(1, 30), new(2, 10), new(3, 20)]).IsSuccess);

        Assert.Equal([3, 1, 2], _items.Select(item => item.DisplayOrder));
    }

    /// <summary>Each pair is an id and its place.</summary>
    [Theory]
    [InlineData("")]
    [InlineData("1:1 2:2")]
    [InlineData("1:1 2:2 3:3 4:4")]
    [InlineData("1:1 2:2 4:3")]
    [InlineData("1:1 2:2 2:3")]
    [InlineData("1:1 2:2 3:3 3:4")]
    [InlineData("1:1 2:2 3:2")]
    public void Missing_extra_and_repeated_items_change_nothing(string pairs)
    {
        ItemPosition[] positions =
        [
            .. pairs.Split(' ', StringSplitOptions.RemoveEmptyEntries)
                .Select(pair => new ItemPosition(pair[0] - '0', pair[2] - '0')),
        ];

        var result = DisplayOrder.Apply(_items, positions);

        Assert.Equal("ORDER_OUT_OF_DATE", result.Error.Code);
        Assert.Equal(ErrorType.Conflict, result.Error.Type);
        Assert.Equal([1, 2, 3], _items.Select(item => item.DisplayOrder));
    }

    [Fact]
    public void New_item_goes_last()
    {
        Assert.Equal(1, DisplayOrder.Next(Array.Empty<Item>()));
        Assert.Equal(8, DisplayOrder.Next([new Item(1, 7), new Item(2, 3)]));
    }

    private sealed class Item(int id, int order) : Entity<int>(id), IOrdered
    {
        public int DisplayOrder { get; private set; } = order;

        public void MoveTo(int position) => DisplayOrder = position;
    }
}
