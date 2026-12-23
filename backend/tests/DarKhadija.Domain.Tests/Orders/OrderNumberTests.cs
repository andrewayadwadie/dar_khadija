using DarKhadija.Domain.Orders;

namespace DarKhadija.Domain.Tests.Orders;

/// <summary>T004: DK-YYMMDD-XXXX. Which day it is in Cairo is worked out by CairoTime, see CairoTimeTests.</summary>
public sealed class OrderNumberTests
{
    private static readonly DateOnly Day = new(2026, 12, 3);

    [Fact]
    public void Candidates_carry_the_day_and_four_digits_and_differ()
    {
        var candidates = OrderNumber.Candidates(Day);

        Assert.Equal(OrderNumber.CandidateCount, candidates.Distinct().Count());
        Assert.All(candidates, number =>
        {
            Assert.Matches(@"\ADK-261203-[0-9]{4}\z", number);
            Assert.Equal(OrderNumber.Length, number.Length);
        });
    }

    [Fact]
    public void The_digits_do_not_follow_the_language_of_the_server()
    {
        var before = System.Globalization.CultureInfo.CurrentCulture;
        try
        {
            System.Globalization.CultureInfo.CurrentCulture = new System.Globalization.CultureInfo("ar-SA"); // Another calendar, too.
            Assert.All(OrderNumber.Candidates(Day), number => Assert.StartsWith("DK-261203-", number, StringComparison.Ordinal));
        }
        finally
        {
            System.Globalization.CultureInfo.CurrentCulture = before;
        }
    }

    [Fact]
    public void The_first_free_candidate_is_taken()
    {
        string[] candidates = ["DK-261203-0001", "DK-261203-0002", "DK-261203-0003"];

        Assert.Equal("DK-261203-0001", OrderNumber.FirstFree(candidates, []));
        Assert.Equal("DK-261203-0003", OrderNumber.FirstFree(candidates, ["DK-261203-0002", "DK-261203-0001"]));
        Assert.Null(OrderNumber.FirstFree(candidates, candidates));
    }
}
