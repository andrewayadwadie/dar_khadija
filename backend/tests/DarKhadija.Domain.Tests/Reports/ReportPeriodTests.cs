using System.Globalization;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reports;

namespace DarKhadija.Domain.Tests.Reports;

/// <summary>T003 (015): the days a figure is about, and those it is compared with (FR-001c). All of them are days in Cairo.</summary>
public class ReportPeriodTests
{
    private const string Now = "2026-12-26 10:30"; // A Saturday.

    [Theory]
    [InlineData(PeriodChoice.Today, "2026-12-26", "2026-12-26", "2026-12-25", "2026-12-25")]
    [InlineData(PeriodChoice.Last7, "2026-12-20", "2026-12-26", "2026-12-13", "2026-12-19")]
    [InlineData(PeriodChoice.Last30, "2026-11-27", "2026-12-26", "2026-10-28", "2026-11-26")]
    [InlineData(PeriodChoice.ThisMonth, "2026-12-01", "2026-12-26", "2026-11-01", "2026-11-26")]
    public void A_choice_ends_today_and_is_compared_until_the_same_time_of_day(
        PeriodChoice choice, string first, string last, string earlierFirst, string earlierLast)
    {
        var period = Period(choice).Value;

        Assert.Equal(Days(first, last), period.Days);
        Assert.Equal(Days(earlierFirst, earlierLast), period.Before);
        Assert.Equal(Clock($"{earlierLast} 10:30"), period.BeforeEndsAt);
        Assert.True(period.IsComparedUntilNow);
    }

    [Theory]
    [InlineData("2026-12-01 09:00", "2026-11-01", "2026-11-01", "2026-11-01 09:00")]
    [InlineData("2027-01-15 09:00", "2026-12-01", "2026-12-15", "2026-12-15 09:00")]
    [InlineData("2027-03-28 09:00", "2027-02-01", "2027-02-28", "2027-02-28 09:00")]
    [InlineData("2027-03-29 09:00", "2027-02-01", "2027-02-28", "2027-03-01 00:00")] // February is over, so all of it counts.
    [InlineData("2027-03-31 09:00", "2027-02-01", "2027-02-28", "2027-03-01 00:00")]
    [InlineData("2028-03-29 09:00", "2028-02-01", "2028-02-29", "2028-02-29 09:00")]
    [InlineData("2028-02-29 09:00", "2028-01-01", "2028-01-29", "2028-01-29 09:00")]
    public void This_month_is_compared_with_the_same_days_of_last_month(string now, string first, string last, string until)
    {
        var period = Period(PeriodChoice.ThisMonth, now: now).Value;

        Assert.Equal((Days(first, last), Clock(until)), (period.Before, period.BeforeEndsAt));
        Assert.Equal(!until.EndsWith("00:00", StringComparison.Ordinal), period.IsComparedUntilNow);
    }

    [Theory]
    [InlineData("2026-12-01", "2026-12-10", "2026-11-21", "2026-11-30", "2026-12-01 00:00")] // Over, so whole days.
    [InlineData("2026-12-25", "2026-12-25", "2026-12-24", "2026-12-24", "2026-12-25 00:00")]
    [InlineData("2026-12-26", "2026-12-26", "2026-12-25", "2026-12-25", "2026-12-25 10:30")]
    [InlineData("2025-12-26", "2026-12-26", "2024-12-25", "2025-12-25", "2025-12-25 10:30")] // 366 days.
    public void Chosen_days_are_compared_with_as_many_just_before(
        string from, string to, string first, string last, string until)
    {
        var period = Period(PeriodChoice.Custom, from, to).Value;

        Assert.Equal(Days(from, to), period.Days);
        Assert.Equal((Days(first, last), Clock(until)), (period.Before, period.BeforeEndsAt));
        Assert.Equal(!until.EndsWith("00:00", StringComparison.Ordinal), period.IsComparedUntilNow);
        Assert.Equal(period.Days.Count, period.Before.Count);
    }

    [Theory]
    [InlineData(PeriodChoice.Custom, "2025-12-25", "2026-12-26", "to")] // 367 days.
    [InlineData(PeriodChoice.Custom, "2026-12-10", "2026-12-09", "to")]
    [InlineData(PeriodChoice.Custom, "2026-12-20", "2026-12-27", "to")] // Tomorrow.
    [InlineData(PeriodChoice.Custom, "2026-12-20", null, "to")]
    [InlineData(PeriodChoice.Custom, null, "2026-12-20", "from")]
    [InlineData(PeriodChoice.Custom, null, null, "from", "to")]
    [InlineData(PeriodChoice.Custom, "1999-12-31", "2000-01-01", "from")]
    [InlineData(PeriodChoice.Custom, "0001-01-01", "0001-01-02", "from")]
    [InlineData(PeriodChoice.Custom, "2026-12-20", "9999-12-31", "to")]
    [InlineData(PeriodChoice.Last7, "2026-12-20", null, "from")] // The days belong to Custom alone.
    [InlineData(PeriodChoice.Today, null, "2026-12-26", "to")]
    [InlineData((PeriodChoice)0, null, null, "period")]
    [InlineData((PeriodChoice)9, null, null, "period")]
    public void Days_that_make_no_period_are_refused_at_their_field(PeriodChoice choice, string? from, string? to, params string[] fields)
    {
        var error = Period(choice, from, to).Error;

        Assert.Equal(("VALIDATION_FAILED", ErrorType.Validation), (error.Code, error.Type));
        Assert.Equal(fields, error.Fields!.Keys.Order(StringComparer.Ordinal));
    }

    [Theory]
    [InlineData("2026-12-26", "2026-12-26", "2026-12-13", "2026-12-26", DayGroup.Day)] // Never a single bar.
    [InlineData("2026-12-01", "2026-12-13", "2026-11-30", "2026-12-13", DayGroup.Day)] // 13 days.
    [InlineData("2026-12-01", "2026-12-14", "2026-12-01", "2026-12-14", DayGroup.Day)]
    [InlineData("2026-10-01", "2026-12-01", "2026-10-01", "2026-12-01", DayGroup.Day)] // 62 days.
    [InlineData("2026-10-01", "2026-12-02", "2026-10-01", "2026-12-02", DayGroup.Month)] // 63 days.
    public void The_chart_has_14_to_62_days_or_else_months(string from, string to, string first, string last, DayGroup unit)
    {
        var period = Period(PeriodChoice.Custom, from, to).Value;

        Assert.Equal((Days(first, last), unit), (period.ChartDays, period.ChartUnit));
    }

    [Fact]
    public void A_week_begins_on_Saturday_and_the_first_and_last_may_be_parts() => Assert.Equal(
        [Days("2026-12-28", "2027-01-01"), Days("2027-01-02", "2027-01-08"), Days("2027-01-09", "2027-01-10")],
        Days("2026-12-28", "2027-01-10").Split(DayGroup.Week));

    [Fact]
    public void One_week_from_Saturday_to_Friday_is_not_split() => Assert.Equal(
        [Days("2026-12-26", "2027-01-01")], Days("2026-12-26", "2027-01-01").Split(DayGroup.Week));

    [Fact]
    public void Months_have_their_own_lengths_and_the_first_and_last_may_be_parts() => Assert.Equal(
        [Days("2027-12-15", "2027-12-31"), Days("2028-01-01", "2028-01-31"), Days("2028-02-01", "2028-02-29"), Days("2028-03-01", "2028-03-01")],
        Days("2027-12-15", "2028-03-01").Split(DayGroup.Month));

    [Fact]
    public void Every_day_is_its_own_part()
    {
        var parts = Days("2026-12-30", "2027-01-02").Split(DayGroup.Day);

        Assert.Equal(4, parts.Count);
        Assert.Equal((Days("2026-12-30", "2026-12-30"), Days("2027-01-02", "2027-01-02")), (parts[0], parts[^1]));
    }

    private static Result<ReportPeriod> Period(PeriodChoice choice, string? from = null, string? to = null, string now = Now) =>
        ReportPeriod.Create(choice, from is null ? null : Day(from), to is null ? null : Day(to), Clock(now));

    private static DaySpan Days(string first, string last) => new(Day(first), Day(last));

    private static DateOnly Day(string day) => DateOnly.Parse(day, CultureInfo.InvariantCulture);

    private static DateTime Clock(string time) => DateTime.Parse(time, CultureInfo.InvariantCulture);
}
