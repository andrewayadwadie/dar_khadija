namespace DarKhadija.Application.Abstractions;

/// <summary>Days as people in Egypt mean them. Times are stored in UTC.</summary>
public static class CairoTime
{
    private static readonly TimeZoneInfo Zone = TimeZoneInfo.FindSystemTimeZoneById("Africa/Cairo");

    /// <summary>What a clock on a wall in Cairo shows at this time.</summary>
    public static DateTime At(DateTime utc) => TimeZoneInfo.ConvertTimeFromUtc(utc, Zone);

    public static DateOnly DateAt(DateTime utc) => DateOnly.FromDateTime(At(utc));

    /// <summary>The UTC time at which this day begins in Cairo.</summary>
    public static DateTime StartOf(DateOnly day) => UtcOf(day.ToDateTime(TimeOnly.MinValue));

    /// <summary>
    /// The moment at which a clock in Cairo shows this. A time that comes twice, when winter time starts, is the second one.
    /// </summary>
    public static DateTime UtcOf(DateTime clock)
    {
        var time = DateTime.SpecifyKind(clock, DateTimeKind.Unspecified);

        // Summer time starts at midnight, so on that day the clock goes from 00:00 straight to 01:00.
        return TimeZoneInfo.ConvertTimeToUtc(Zone.IsInvalidTime(time) ? time.Date.AddHours(1) : time, Zone);
    }
}
