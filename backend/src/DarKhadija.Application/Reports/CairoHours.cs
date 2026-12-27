using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Reports;

namespace DarKhadija.Application.Reports;

/// <summary>What a query added up for one hour of UTC, grouped by the date and the hour of a time.</summary>
public interface IUtcHour
{
    DateTime Date { get; }

    int Hour { get; }
}

/// <summary>A day, week or month, or the part of it that is asked for, and what happened in it.</summary>
public sealed record DayPart<THour>(DaySpan Days, IReadOnlyList<THour> Hours) where THour : IUtcHour;

/// <summary>
/// Turns the hours that SQL adds up into days in Cairo (015). SQL Server has a time zone table of its own, and Egypt has
/// changed its summer time before: with two tables one order could be on two days. Cairo is whole hours away from UTC,
/// so an hour never belongs to two days.
/// </summary>
public static class CairoHours
{
    public static DateOnly DayOf(IUtcHour hour)
    {
        ArgumentNullException.ThrowIfNull(hour);
        return CairoTime.DateAt(DateTime.SpecifyKind(hour.Date.Date, DateTimeKind.Utc).AddHours(hour.Hour));
    }

    /// <summary>Every part of the days in order, also those in which nothing happened.</summary>
    /// <param name="hours">In any order. Those outside of the days are in no part.</param>
    public static IReadOnlyList<DayPart<THour>> Split<THour>(DaySpan days, DayGroup by, IEnumerable<THour> hours) where THour : IUtcHour
    {
        var perDay = hours.ToLookup(hour => DayOf(hour));
        return [.. days.Split(by).Select(part => new DayPart<THour>(
            part, [.. Enumerable.Range(0, part.Count).SelectMany(day => perDay[part.First.AddDays(day)])]))];
    }
}
