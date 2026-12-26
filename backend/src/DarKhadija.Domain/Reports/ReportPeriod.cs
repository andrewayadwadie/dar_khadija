using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Reports;

public enum PeriodChoice : byte
{
    Today = 1,
    Last7 = 2,
    Last30 = 3,
    ThisMonth = 4,

    /// <summary>The only one that comes with days.</summary>
    Custom = 5,
}

/// <summary>
/// The days that the overview or a report is about, and those before them that they are compared with (015, FR-001c).
/// Everything in here is what a clock and a calendar in Cairo show.
/// </summary>
public sealed record ReportPeriod
{
    public const int MaxDays = 366;

    /// <summary>A chart has one bar for each of them, and above that one for each month.</summary>
    public const int MaxDaysInChart = 62;

    /// <summary>A chart of fewer would say nothing, so it begins earlier.</summary>
    public const int MinDaysInChart = 14;

    /// <summary>Far enough from the first day that .NET knows.</summary>
    private static readonly DateOnly FirstDay = new(2000, 1, 1);

    private ReportPeriod(DaySpan days, DaySpan before, TimeOnly? until)
    {
        Days = days;
        Before = before;
        IsComparedUntilNow = until is not null;
        BeforeEndsAt = until is { } time ? before.Last.ToDateTime(time) : before.Last.AddDays(1).ToDateTime(TimeOnly.MinValue);
        (ChartDays, ChartUnit) = days.Count switch
        {
            < MinDaysInChart => (days with { First = days.Last.AddDays(1 - MinDaysInChart) }, DayGroup.Day),
            <= MaxDaysInChart => (days, DayGroup.Day),
            _ => (days, DayGroup.Month),
        };
    }

    public DaySpan Days { get; }

    /// <summary>As many days just before, or for "this month" the same days of last month.</summary>
    public DaySpan Before { get; }

    /// <summary>
    /// The first moment that does not belong to <see cref="Before"/>. Today is not over, so a period that ends today is
    /// compared until the same time of day.
    /// </summary>
    public DateTime BeforeEndsAt { get; }

    /// <summary>Whether <see cref="Before"/> ends at the present time of day, and not with a whole day.</summary>
    public bool IsComparedUntilNow { get; }

    public DaySpan ChartDays { get; }

    public DayGroup ChartUnit { get; }

    /// <param name="from">Only with <see cref="PeriodChoice.Custom"/>, like <paramref name="to"/>, which is included.</param>
    /// <param name="now">What a clock in Cairo shows.</param>
    public static Result<ReportPeriod> Create(PeriodChoice choice, DateOnly? from, DateOnly? to, DateTime now)
    {
        var today = DateOnly.FromDateTime(now);
        var wrong = Check(choice, from, to, today);
        if (wrong.Count > 0)
        {
            return new Error("VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation) { Fields = wrong };
        }

        var days = choice switch
        {
            PeriodChoice.Today => new DaySpan(today, today),
            PeriodChoice.Last7 => new DaySpan(today.AddDays(-6), today),
            PeriodChoice.Last30 => new DaySpan(today.AddDays(-29), today),
            PeriodChoice.ThisMonth => new DaySpan(new DateOnly(today.Year, today.Month, 1), today),
            _ => new DaySpan(from!.Value, to!.Value),
        };
        var before = new DaySpan(days.First.AddDays(-days.Count), days.First.AddDays(-1));
        var isOver = days.Last < today;
        if (choice is PeriodChoice.ThisMonth)
        {
            var first = days.First.AddMonths(-1);
            var length = days.First.DayNumber - first.DayNumber;
            before = new DaySpan(first, first.AddDays(int.Min(days.Count, length) - 1));
            isOver = days.Count > length;
        }

        return new ReportPeriod(days, before, isOver ? null : TimeOnly.FromDateTime(now));
    }

    /// <summary>The fields that make no period, each with why.</summary>
    private static Dictionary<string, string[]> Check(PeriodChoice choice, DateOnly? from, DateOnly? to, DateOnly today)
    {
        Dictionary<string, string[]> wrong = [];
        if (choice is not PeriodChoice.Custom)
        {
            if (!Enum.IsDefined(choice))
            {
                wrong["period"] = ["Pick one of the periods."];
            }

            foreach (var (field, day) in new[] { ("from", from), ("to", to) }.Where(sent => sent.Item2 is not null))
            {
                wrong[field] = ["Only with the period Custom."];
            }

            return wrong;
        }

        if (from is null || from < FirstDay)
        {
            wrong["from"] = [from is null ? "Pick the first day." : $"Not before {FirstDay:yyyy-MM-dd}."];
        }

        if (to is null || to > today)
        {
            wrong["to"] = [to is null ? "Pick the last day." : "Not after today."];
        }

        if (wrong.Count == 0 && new DaySpan(from!.Value, to!.Value).Count is < 1 or > MaxDays)
        {
            wrong["to"] = [$"From the first day on, and at most {MaxDays} days."];
        }

        return wrong;
    }
}
