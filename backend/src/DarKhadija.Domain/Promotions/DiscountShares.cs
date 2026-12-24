namespace DarKhadija.Domain.Promotions;

/// <summary>
/// Splits a discount over the lines it counts for, by what each of them costs (012, FR-012). The shares are kept with
/// the order: a line that comes back takes off what was paid for it.
/// </summary>
public static class DiscountShares
{
    private const decimal Pound = 1;

    private const decimal Piastre = 0.01m;

    /// <summary>
    /// One share for each line, in the same order. They are whole pounds unless an amount has piastres, add up to the
    /// discount, and are never more than their line. What rounding leaves over goes to the lines that cost most.
    /// </summary>
    /// <param name="discount">At most what the lines cost together.</param>
    public static IReadOnlyList<decimal> Split(IReadOnlyList<decimal> lineTotals, decimal discount)
    {
        ArgumentNullException.ThrowIfNull(lineTotals);
        var sum = lineTotals.Sum();
        ArgumentOutOfRangeException.ThrowIfNegative(discount);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(discount, sum);
        if (discount == 0)
        {
            return [.. lineTotals.Select(_ => 0m)];
        }

        var unit = decimal.IsInteger(discount) && lineTotals.All(decimal.IsInteger) ? Pound : Piastre;
        decimal[] shares = [.. lineTotals.Select(total => decimal.Floor(discount * total / sum / unit) * unit)];

        // Less than one unit was cut off each line, so there is less left than one unit for each.
        var left = discount - shares.Sum();
        foreach (var line in Enumerable.Range(0, shares.Length).OrderByDescending(line => lineTotals[line]))
        {
            if (left == 0)
            {
                break;
            }

            if (shares[line] + unit <= lineTotals[line])
            {
                shares[line] += unit;
                left -= unit;
            }
        }

        return shares;
    }
}
