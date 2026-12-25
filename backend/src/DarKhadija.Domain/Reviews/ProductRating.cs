namespace DarKhadija.Domain.Reviews;

/// <summary>How many reviews gave each number of stars, without the declined ones.</summary>
public sealed record StarCounts
{
    public StarCounts(int one, int two, int three, int four, int five)
    {
        int[] stars = [one, two, three, four, five];
        foreach (var count in stars)
        {
            ArgumentOutOfRangeException.ThrowIfNegative(count);
        }

        (One, Two, Three, Four, Five) = (one, two, three, four, five);
    }

    public int One { get; }

    public int Two { get; }

    public int Three { get; }

    public int Four { get; }

    public int Five { get; }
}

/// <summary>
/// The figures shoppers see on a product (013, FR-002, FR-003), always counted from its reviews. In a row of its own,
/// because writing to the product would change its row version under an admin who has it open. That row is also what the
/// reviews of one product take turns on.
/// </summary>
public sealed class ProductRating
{
    internal ProductRating()
    {
    }

    public int ProductId { get; private set; }

    public int Star1 { get; private set; }

    public int Star2 { get; private set; }

    public int Star3 { get; private set; }

    public int Star4 { get; private set; }

    public int Star5 { get; private set; }

    public int Count { get; private set; }

    /// <summary>With two places. 0 while there are no ratings.</summary>
    public decimal Average { get; private set; }

    /// <returns>False when every number was right already.</returns>
    public bool Replace(StarCounts stars)
    {
        ArgumentNullException.ThrowIfNull(stars);
        if (stars == new StarCounts(Star1, Star2, Star3, Star4, Star5))
        {
            return false;
        }

        (Star1, Star2, Star3, Star4, Star5) = (stars.One, stars.Two, stars.Three, stars.Four, stars.Five);
        Count = Star1 + Star2 + Star3 + Star4 + Star5;
        var sum = Star1 + (2m * Star2) + (3m * Star3) + (4m * Star4) + (5m * Star5);
        Average = Count == 0 ? 0 : decimal.Round(sum / Count, 2, MidpointRounding.AwayFromZero);
        return true;
    }
}
