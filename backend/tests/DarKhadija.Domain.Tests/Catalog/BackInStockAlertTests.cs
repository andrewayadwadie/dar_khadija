using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using static DarKhadija.Domain.Catalog.AlertEvent;
using static DarKhadija.Domain.Catalog.AlertState;

namespace DarKhadija.Domain.Tests.Catalog;

/// <summary>T003 (016, plan.md, Rules): an alert from asking to deleting. It belongs to a number, not to an account.</summary>
public sealed class BackInStockAlertTests
{
    private static readonly DateTime Noon = new(2026, 12, 27, 10, 0, 0, DateTimeKind.Utc);

    private static readonly PhoneNumber Phone = PhoneNumber.CreateEgyptianMobile("01012345678").Value;

    /// <summary>What is not here changes nothing.</summary>
    private static readonly Dictionary<(AlertState From, AlertEvent Happened), AlertState> Table = new()
    {
        [(Open, Found)] = Due,
        [(Due, SoldOutAgain)] = Open,
        [(Due, Started)] = Sending,
        [(Due, Taken)] = Sent, // WhatsApp said no, and took it all the same.
        [(Due, Refused)] = Failed,
        [(Due, GivenUp)] = Failed,
        [(Sending, SoldOutAgain)] = Open,
        [(Sending, Started)] = Sending, // Once more, after ten minutes without a report.
        [(Sending, Taken)] = Sent,
        [(Sending, PutBack)] = Due,
        [(Sending, Refused)] = Failed,
        [(Sending, GivenUp)] = Failed,
        [(Sent, Refused)] = Failed,
    };

    [Fact]
    public void It_is_open_from_asking_and_knows_nobody()
    {
        var alert = BackInStockAlert.Ask(11, Phone, Language.En, Noon);

        Assert.Equal((11, Phone, Language.En, Open), (alert.VariantId, alert.Phone, alert.Locale, alert.State));
        Assert.Equal((Noon, Noon, null), (alert.AskedAt, alert.StateAt, alert.ProviderId));
    }

    [Fact]
    public void Every_state_answers_every_event_as_the_table_says()
    {
        foreach (var from in Enum.GetValues<AlertState>())
        {
            foreach (var happened in Enum.GetValues<AlertEvent>())
            {
                AlertState? expected = Table.TryGetValue((from, happened), out var to) ? to : null;
                Assert.True(expected == BackInStockAlert.Next(from, happened), $"{from}, {happened}");
                Assert.Equal(expected is not null, BackInStockAlert.StatesFor(happened).Contains(from));
            }
        }
    }

    /// <summary>So one statement can note it, whichever of these states it finds.</summary>
    [Fact]
    public void An_event_leads_to_one_state_wherever_it_counts() => Assert.All(Enum.GetValues<AlertEvent>(), happened =>
        Assert.Single(BackInStockAlert.StatesFor(happened).Select(from => BackInStockAlert.Next(from, happened)).Distinct()));

    [Theory]
    [InlineData(Open, true)]
    [InlineData(Due, true)]
    [InlineData(Sending, true)]
    [InlineData(Sent, false)]
    [InlineData(Failed, false)]
    public void She_waits_until_it_was_sent_or_failed(AlertState state, bool waits) =>
        Assert.Equal(waits, BackInStockAlert.WaitingStates.Contains(state));

    [Fact]
    public void Ten_minutes_belong_to_the_report_while_nobody_knows_whether_it_was_sent()
    {
        Assert.Equal(TimeSpan.FromMinutes(10), BackInStockAlert.WaitForReport(Sending, Noon, Noon));
        Assert.Equal(TimeSpan.FromSeconds(1), BackInStockAlert.WaitForReport(Sending, Noon, Noon.AddSeconds(599)));
        Assert.Null(BackInStockAlert.WaitForReport(Sending, Noon, Noon.AddMinutes(10)));
        Assert.All([Open, Due, Sent, Failed], state => Assert.Null(BackInStockAlert.WaitForReport(state, Noon, Noon)));
    }

    [Fact]
    public void It_is_deleted_six_months_after_asking_or_thirty_days_after_its_end()
    {
        Assert.Equal(Noon.AddMonths(-6), BackInStockAlert.AskedBefore(Noon));
        Assert.Equal(Noon.AddDays(-30), BackInStockAlert.EndedBefore(Noon));

        Assert.True(BackInStockAlert.IsOver(Open, Noon.AddMonths(-6), Noon, Noon));
        Assert.False(BackInStockAlert.IsOver(Open, Noon.AddMonths(-6).AddSeconds(1), Noon.AddMonths(-9), Noon));
        foreach (var state in new[] { Sent, Failed })
        {
            Assert.True(BackInStockAlert.IsOver(state, Noon.AddDays(-31), Noon.AddDays(-30), Noon));
            Assert.False(BackInStockAlert.IsOver(state, Noon.AddMonths(-9), Noon.AddDays(-30).AddSeconds(1), Noon));
        }

        // On its way at this moment.
        Assert.All([Due, Sending], state => Assert.False(BackInStockAlert.IsOver(state, Noon.AddYears(-1), Noon.AddYears(-1), Noon)));
    }

    [Fact]
    public void A_number_waits_for_twenty_sizes_at_most() => Assert.Equal(20, BackInStockAlert.MaxPerPhone);
}
