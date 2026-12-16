using DarKhadija.Application.Abstractions;

namespace DarKhadija.Application.Tests;

public sealed class CairoTimeTests
{
    [Theory]
    [InlineData("2026-01-10", "2026-01-09T22:00:00Z")] // Winter: two hours ahead.
    [InlineData("2026-07-10", "2026-07-09T21:00:00Z")] // Summer: three hours ahead.
    [InlineData("2026-04-24", "2026-04-23T22:00:00Z")] // Summer time starts, and this day has no midnight.
    [InlineData("2026-10-30", "2026-10-29T22:00:00Z")] // Winter time starts at this midnight.
    public void Day_starts_at_midnight_in_cairo(string day, string expected) => Assert.Equal(
        DateTimeOffset.Parse(expected, System.Globalization.CultureInfo.InvariantCulture).UtcDateTime,
        CairoTime.StartOf(DateOnly.Parse(day, System.Globalization.CultureInfo.InvariantCulture)));
}
