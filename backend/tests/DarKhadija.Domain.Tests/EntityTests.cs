using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Tests;

public class EntityTests
{
    private sealed class Dress(int id) : Entity<int>(id);

    private sealed class Bag(int id) : Entity<int>(id);

    [Fact]
    public void Same_type_and_id_are_equal()
    {
        Assert.Equal(new Dress(1), new Dress(1));
        Assert.Equal(new Dress(1).GetHashCode(), new Dress(1).GetHashCode());
    }

    [Fact]
    public void Different_id_or_type_are_not_equal()
    {
        Assert.NotEqual(new Dress(1), new Dress(2));
        Assert.False(new Dress(1).Equals(new Bag(1)));
    }

    [Fact]
    public void Unsaved_entities_are_equal_only_to_themselves()
    {
        var unsaved = new Dress(0);

        Assert.NotEqual(unsaved, new Dress(0));
        Assert.True(unsaved.Equals(unsaved));
    }
}
