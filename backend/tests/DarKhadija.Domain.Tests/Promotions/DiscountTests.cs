using DarKhadija.Domain.Promotions;
using static DarKhadija.Domain.Tests.Promotions.CouponSamples;

namespace DarKhadija.Domain.Tests.Promotions;

/// <summary>T005: how much a coupon takes off, and from which line (012, FR-011, FR-012, SC-003a).</summary>
public sealed class DiscountTests
{
    private static decimal Discount(CouponTerms terms, params decimal[] totals) =>
        new CouponCheck("EID20", Single(terms), new CouponUsage(0), During)
            .Judge(Bag([.. totals.Select((total, index) => Line(index + 1, total))]), isDeliveryFree: false).Discount;

    /// <summary>An attribute cannot hold a decimal.</summary>
    private static decimal Pounds(double amount) => decimal.Round((decimal)amount, 2);

    [Fact]
    public void A_percentage_is_rounded_up_to_a_whole_pound()
    {
        Assert.Equal(50, Discount(Terms with { Value = 15 }, 333)); // 49.95
        Assert.Equal(300, Discount(Terms, 1500));
        Assert.Equal(1, Discount(Terms with { Value = 1 }, 1));
    }

    [Fact]
    public void It_never_passes_its_maximum_or_what_the_lines_cost()
    {
        Assert.Equal(300, Discount(Terms with { MaxDiscount = 300 }, 1501));
        Assert.Equal(299, Discount(Terms with { MaxDiscount = 300 }, 1495));
        Assert.Equal(1499, Discount(Terms with { Value = 100 }, 1000, 499));
        Assert.Equal(99.50m, Discount(Terms with { Value = 100 }, 99.50m)); // Rounded up it would be 100.
    }

    [Fact]
    public void A_fixed_amount_is_at_most_what_the_lines_cost()
    {
        Assert.Equal(150, Discount(Fixed(150), 1000));
        Assert.Equal(120, Discount(Fixed(150), 120));
        Assert.Equal(99.50m, Discount(Fixed(150), 99.50m));
    }

    [Theory]
    [InlineData(300, new[] { 1200d, 300d }, new[] { 240d, 60d })]
    [InlineData(100, new[] { 100d, 100d, 100d }, new[] { 34d, 33d, 33d })] // The first of equal lines gets the rest.
    [InlineData(50, new[] { 10d, 333d, 20d }, new[] { 1d, 46d, 3d })] // Two pounds are left, for the two largest.
    [InlineData(3, new[] { 1d, 1d, 1d }, new[] { 1d, 1d, 1d })]
    [InlineData(2, new[] { 0d, 1d, 2d }, new[] { 0d, 0d, 2d })]
    [InlineData(10, new[] { 99.50d, 0.50d }, new[] { 9.95d, 0.05d })]
    [InlineData(10.01, new[] { 50d, 50d }, new[] { 5.01d, 5d })]
    [InlineData(0, new[] { 50d, 50d }, new[] { 0d, 0d })]
    public void The_discount_is_split_by_what_each_line_costs(double discount, double[] totals, double[] shares) =>
        Assert.Equal(
            shares.Select(Pounds),
            DiscountShares.Split([.. totals.Select(Pounds)], Pounds(discount)));

    [Fact]
    public void The_shares_of_any_bag_add_up_and_never_pass_their_line()
    {
        var random = new Random(12);
        for (var round = 0; round < 5000; round++)
        {
            var hasPiastres = round % 3 == 0;
            var unit = hasPiastres ? 0.01m : 1;
            decimal[] totals = [.. Enumerable.Range(0, random.Next(1, 31)).Select(_ => random.Next(1, 300_000) * unit)];
            var sum = totals.Sum();
            var discount = random.Next(0, (int)(sum / unit) + 1) * unit;

            var shares = DiscountShares.Split(totals, discount);

            Assert.Equal(discount, shares.Sum());
            Assert.All(shares.Zip(totals), line => Assert.InRange(line.First, 0, line.Second));
            Assert.All(shares, share => Assert.Equal(0, share % unit));
        }
    }
}
