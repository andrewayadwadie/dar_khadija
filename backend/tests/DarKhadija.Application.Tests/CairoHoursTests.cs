using System.Globalization;
using DarKhadija.Application.Reports;
using DarKhadija.Domain.Reports;

namespace DarKhadija.Application.Tests;

/// <summary>T005 (015): SQL adds up by UTC hour, and here the hours become days, weeks and months in Cairo.</summary>
public sealed class CairoHoursTests
{
    [Theory]
    [InlineData("2026-01-09", 21, "2026-01-09")] // Winter: 23:00.
    [InlineData("2026-01-09", 22, "2026-01-10")]
    [InlineData("2026-07-09", 20, "2026-07-09")] // Summer: 23:00.
    [InlineData("2026-07-09", 21, "2026-07-10")]
    [InlineData("2026-04-23", 21, "2026-04-23")] // Summer time starts: 23:00, and an hour later it is 01:00.
    [InlineData("2026-04-23", 22, "2026-04-24")]
    [InlineData("2026-10-29", 20, "2026-10-29")] // Winter time starts: 23:00 comes twice.
    [InlineData("2026-10-29", 21, "2026-10-29")]
    [InlineData("2026-10-29", 22, "2026-10-30")]
    [InlineData("2026-12-31", 22, "2027-01-01")]
    public void An_hour_belongs_to_the_day_it_is_in_Cairo(string utcDate, int utcHour, string day) =>
        Assert.Equal(Day(day), CairoHours.DayOf(new Orders(Date(utcDate), utcHour, 1)));

    [Fact]
    public void Every_part_of_the_days_is_there_also_without_an_hour()
    {
        Orders[] hours = [new(Date("2026-12-24"), 21, 1), new(Date("2026-12-24"), 22, 2), new(Date("2026-12-25"), 10, 4), new(Date("2026-12-26"), 23, 8)];

        Assert.Equal(
            [("2026-12-24", 1), ("2026-12-25", 6), ("2026-12-26", 0), ("2026-12-27", 8)],
            Counted("2026-12-24", "2026-12-27", DayGroup.Day, hours));
    }

    [Fact]
    public void Hours_become_weeks_from_Saturday_and_months()
    {
        // Friday 23:00, Saturday 00:00, 31 December 23:00 and 1 January 00:00.
        Orders[] hours =
        [
            new(Date("2026-12-25"), 21, 1), new(Date("2026-12-25"), 22, 2), new(Date("2026-12-31"), 21, 4), new(Date("2026-12-31"), 22, 8),
        ];

        Assert.Equal([("2026-12-20", 1), ("2026-12-26", 14), ("2027-01-02", 0)], Counted("2026-12-20", "2027-01-03", DayGroup.Week, hours));
        Assert.Equal([("2026-12-20", 7), ("2027-01-01", 8)], Counted("2026-12-20", "2027-01-03", DayGroup.Month, hours));
    }

    [Fact]
    public void The_two_days_on_which_the_clock_changes_have_23_and_25_hours()
    {
        Assert.Equal([("2026-04-23", 24), ("2026-04-24", 23), ("2026-04-25", 24)],
            Counted("2026-04-23", "2026-04-25", DayGroup.Day, EveryHour("2026-04-22", 5)));
        Assert.Equal([("2026-10-28", 24), ("2026-10-29", 25), ("2026-10-30", 24)],
            Counted("2026-10-28", "2026-10-30", DayGroup.Day, EveryHour("2026-10-27", 5)));
    }

    private sealed record Orders(DateTime Date, int Hour, int Count) : IUtcHour;

    private static IEnumerable<Orders> EveryHour(string first, int days) =>
        Enumerable.Range(0, days * 24).Select(hour => new Orders(Date(first).AddDays(hour / 24), hour % 24, 1));

    private static IEnumerable<(string, int)> Counted(string first, string last, DayGroup by, IEnumerable<Orders> hours) =>
        CairoHours.Split(new DaySpan(Day(first), Day(last)), by, hours).Select(part =>
            (part.Days.First.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), part.Hours.Sum(hour => hour.Count)));

    private static DateOnly Day(string day) => DateOnly.Parse(day, CultureInfo.InvariantCulture);

    /// <summary>As EF gives it back: the date of a UTC time.</summary>
    private static DateTime Date(string day) => DateTime.SpecifyKind(DateTime.Parse(day, CultureInfo.InvariantCulture), DateTimeKind.Utc);
}
