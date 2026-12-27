using static DarKhadija.Domain.Notifications.NotificationEvent;
using static DarKhadija.Domain.Notifications.NotificationState;

namespace DarKhadija.Domain.Notifications;

/// <summary>
/// The states of a message about an order (016, plan.md, Rules). WhatsApp's reports come late, twice, in any order and
/// sometimes before its own answer, so whoever notes an event names the states in which it counts, in one statement:
/// what is not in <see cref="StatesFor"/> changes nothing.
/// </summary>
public static class NotificationRules
{
    /// <summary>After that long without a report, a message whose fate nobody knows is sent once more (FR-001).</summary>
    public static readonly TimeSpan ReportWithin = TimeSpan.FromMinutes(10);

    private static readonly NotificationState[] All = Enum.GetValues<NotificationState>();

    /// <summary>The state after an event, or null when the event does not count in this state.</summary>
    /// <remarks>
    /// A report is believed also when WhatsApp seemed to refuse the message: were it ignored, she would get it twice.
    /// Once it is on her phone, or no longer needed, nothing changes it any more.
    /// </remarks>
    public static NotificationState? Next(NotificationState from, NotificationEvent happened) => (happened, from) switch
    {
        (Started, Waiting or Sending) => Sending,
        (Taken, Waiting or Sending) => Sent,
        (ReachedHer, Waiting or Sending or Sent or Failed) => Arrived,
        (Refused, Waiting or Sending or Sent) => Failed,
        (GivenUp, Waiting or Sending) => Failed,
        (PutBack, Sending) => Waiting,
        (Overtaken, Waiting or Sending or Failed) => Outdated,
        (SentAgain, Failed) => Waiting,
        _ => null,
    };

    /// <summary>The states in which an event counts.</summary>
    public static IReadOnlyList<NotificationState> StatesFor(NotificationEvent happened) =>
        [.. All.Where(from => Next(from, happened) is not null)];

    /// <summary>How long to leave a message alone because its report may still come. Null when it need not wait.</summary>
    public static TimeSpan? WaitForReport(NotificationState state, DateTime stateAt, DateTime now) =>
        state is Sending && stateAt + ReportWithin - now is var left && left > TimeSpan.Zero ? left : null;
}
