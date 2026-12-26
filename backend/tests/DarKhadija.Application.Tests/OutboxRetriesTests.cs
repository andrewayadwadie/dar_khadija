using DarKhadija.Application.Outbox;

namespace DarKhadija.Application.Tests;

/// <summary>T005: when something that could not be sent is tried again (014, plan.md, Outbox and email).</summary>
public sealed class OutboxRetriesTests
{
    private static readonly DateTime Noon = new(2026, 12, 26, 10, 0, 0, DateTimeKind.Utc);

    [Theory]
    [InlineData(1, 1)]
    [InlineData(2, 2)]
    [InlineData(3, 5)]
    [InlineData(4, 15)]
    [InlineData(5, 30)]
    [InlineData(6, 60)]
    [InlineData(7, 60)]
    [InlineData(25, 60)]
    public void It_waits_longer_after_each_try_and_then_an_hour(int attempts, int minutes) =>
        Assert.Equal(Noon.AddHours(3).AddMinutes(minutes), OutboxRetries.NextTry(attempts, Noon, Noon.AddHours(3)));

    [Fact]
    public void After_24_hours_it_is_given_up()
    {
        Assert.Equal(Noon.AddDays(1).AddSeconds(-1).AddHours(1), OutboxRetries.NextTry(28, Noon, Noon.AddDays(1).AddSeconds(-1)));
        Assert.Null(OutboxRetries.NextTry(28, Noon, Noon.AddDays(1)));
        Assert.Null(OutboxRetries.NextTry(1, Noon, Noon.AddDays(3))); // The server was off.
    }

    [Fact]
    public void An_outage_of_a_day_is_bridged()
    {
        var (now, attempts) = (Noon, 1);
        while (OutboxRetries.NextTry(attempts, Noon, now) is { } next)
        {
            (now, attempts) = (next, attempts + 1);
        }

        Assert.True(now >= Noon.AddDays(1), $"The last try was at {now:O}.");
    }
}
