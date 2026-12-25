using System.Globalization;
using DarKhadija.Domain.Reviews;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;

namespace DarKhadija.Domain.Tests.Reviews;

/// <summary>T004: the figures of one product (013, FR-002, FR-003).</summary>
public sealed class ProductRatingTests
{
    [Fact]
    public void A_new_product_has_no_ratings()
    {
        var rating = Draft().Rating;

        Assert.Equal((0, 0, 0, 0, 0, 0, 0m),
            (rating.Star1, rating.Star2, rating.Star3, rating.Star4, rating.Star5, rating.Count, rating.Average));
    }

    [Theory]
    [InlineData(0, 0, 0, 0, 7, "5.00")]
    [InlineData(4, 0, 0, 0, 0, "1.00")]
    [InlineData(0, 0, 0, 1, 1, "4.50")]
    [InlineData(1, 0, 0, 0, 2, "3.67")]
    [InlineData(0, 0, 1, 2, 0, "3.67")]
    [InlineData(0, 0, 2, 1, 0, "3.33")]
    [InlineData(0, 0, 0, 7, 1, "4.13")] // 4.125: half goes up, not to the even number.
    [InlineData(1, 2, 3, 4, 5, "3.67")]
    public void The_average_has_two_places(int one, int two, int three, int four, int five, string average)
    {
        var rating = Draft().Rating;

        rating.Replace(new StarCounts(one, two, three, four, five));

        Assert.Equal((one, two, three, four, five), (rating.Star1, rating.Star2, rating.Star3, rating.Star4, rating.Star5));
        Assert.Equal((one + two + three + four + five, decimal.Parse(average, CultureInfo.InvariantCulture)), (rating.Count, rating.Average));
    }

    [Fact]
    public void New_counts_replace_the_old_ones()
    {
        var rating = Draft().Rating;
        rating.Replace(new StarCounts(1, 2, 3, 4, 5));

        rating.Replace(new StarCounts(0, 0, 0, 2, 0));
        Assert.Equal((0, 0, 0, 2, 0, 2, 4m),
            (rating.Star1, rating.Star2, rating.Star3, rating.Star4, rating.Star5, rating.Count, rating.Average));

        rating.Replace(new StarCounts(0, 0, 0, 0, 0));
        Assert.Equal((0, 0m), (rating.Count, rating.Average));
    }

    [Fact]
    public void It_tells_whether_any_number_changed()
    {
        var rating = Draft().Rating;
        Assert.False(rating.Replace(new StarCounts(0, 0, 0, 0, 0)));

        Assert.True(rating.Replace(new StarCounts(0, 1, 0, 1, 0)));
        Assert.False(rating.Replace(new StarCounts(0, 1, 0, 1, 0)));

        // As many ratings with the same average, but other bars.
        Assert.True(rating.Replace(new StarCounts(0, 0, 2, 0, 0)));
        Assert.Equal((2, 3m), (rating.Count, rating.Average));
    }

    [Fact]
    public void Nobody_gives_less_than_no_stars() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => new StarCounts(0, 0, -1, 0, 3));
}
