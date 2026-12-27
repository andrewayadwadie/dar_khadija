namespace DarKhadija.Domain.Reports;

/// <summary>What the rows of a report and the bars of a chart are.</summary>
public enum DayGroup : byte
{
    Day = 1,

    /// <summary>From Saturday to Friday.</summary>
    Week = 2,
    Month = 3,
}

/// <summary>Whole days in Cairo, the last one included.</summary>
public readonly record struct DaySpan(DateOnly First, DateOnly Last)
{
    public int Count => Last.DayNumber - First.DayNumber + 1;

    /// <summary>All of the days, in order. Of a week or month that begins earlier or ends later only the part that is in here.</summary>
    public IReadOnlyList<DaySpan> Split(DayGroup by)
    {
        List<DaySpan> parts = [];
        for (var first = First; first <= Last;)
        {
            var next = NextStart(first, by);
            parts.Add(new DaySpan(first, next > Last ? Last : next.AddDays(-1)));
            first = next;
        }

        return parts;
    }

    private static DateOnly NextStart(DateOnly day, DayGroup by) => by switch
    {
        DayGroup.Day => day.AddDays(1),
        DayGroup.Week => day.AddDays(DayOfWeek.Saturday - day.DayOfWeek is var left and > 0 ? left : 7),
        DayGroup.Month => new DateOnly(day.Year, day.Month, 1).AddMonths(1),
        _ => throw new ArgumentOutOfRangeException(nameof(by), by, null),
    };
}
