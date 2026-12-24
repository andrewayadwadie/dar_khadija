namespace DarKhadija.Application.Abstractions;

internal static class UtcTime
{
    /// <summary>A moment that was sent with its offset, or as UTC. One without an offset is taken as UTC, which is what the dashboard sends.</summary>
    public static DateTime AsUtc(this DateTime moment) =>
        moment.Kind is DateTimeKind.Local ? moment.ToUniversalTime() : DateTime.SpecifyKind(moment, DateTimeKind.Utc);
}
