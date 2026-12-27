using DarKhadija.Domain.Common;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.ValueObjects;
using static DarKhadija.Domain.Catalog.AlertEvent;
using static DarKhadija.Domain.Catalog.AlertState;

namespace DarKhadija.Domain.Catalog;

/// <summary>Where an alert is (016). What may follow what is in <see cref="BackInStockAlert.Next"/>.</summary>
public enum AlertState : byte
{
    /// <summary>She waits for the size.</summary>
    Open = 1,

    /// <summary>The size can be bought again, and the message is about to go.</summary>
    Due = 2,

    /// <summary>WhatsApp was asked, and nobody knows yet whether it took the message.</summary>
    Sending = 3,
    Sent = 4,
    Failed = 5,
}

/// <summary>What can happen to an alert.</summary>
public enum AlertEvent
{
    /// <summary>Its size can be bought again.</summary>
    Found,

    /// <summary>The size was gone before she was told.</summary>
    SoldOutAgain,

    /// <summary>WhatsApp is about to be asked. Saved on its own, before asking.</summary>
    Started,

    /// <summary>WhatsApp took it, or reports about it.</summary>
    Taken,

    /// <summary>It has surely not been sent, and is tried again later.</summary>
    PutBack,

    /// <summary>WhatsApp will never deliver it.</summary>
    Refused,

    /// <summary>It was tried for a whole day.</summary>
    GivenUp,
}

/// <summary>
/// Somebody who wants to know when a sold-out variant can be bought again (016, FR-002): a proven number, a language and
/// nothing else, also when the number has an account. She is told once.
/// </summary>
/// <remarks>After it was made it is changed only by single updates that name the state they expect.</remarks>
public sealed class BackInStockAlert : Entity<int>
{
    /// <summary>How many sizes one number can wait for at a time.</summary>
    public const int MaxPerPhone = 20;

    public const int MaxProviderIdLength = 128;

    public const int MonthsOpen = 6;

    public const int DaysAfterEnd = 30;

    /// <summary>Of these a number has one at most for each variant.</summary>
    public static readonly IReadOnlyList<AlertState> WaitingStates = [Open, Due, Sending];

    private static readonly AlertState[] All = Enum.GetValues<AlertState>();

    private BackInStockAlert()
    {
    }

    public int VariantId { get; private set; }

    public PhoneNumber Phone { get; private set; } = null!;

    /// <summary>The language she asked in.</summary>
    public Language Locale { get; private set; }

    public AlertState State { get; private set; }

    public DateTime AskedAt { get; private set; }

    /// <summary>Since when it is in this state.</summary>
    public DateTime StateAt { get; private set; }

    /// <summary>WhatsApp's id of the message, once it is known.</summary>
    public string? ProviderId { get; private set; }

    /// <param name="phone">Proven: the one of her account, or confirmed with a code.</param>
    public static BackInStockAlert Ask(int variantId, PhoneNumber phone, Language locale, DateTime now) => new()
    {
        VariantId = variantId,
        Phone = phone,
        Locale = locale,
        State = Open,
        AskedAt = now,
        StateAt = now,
    };

    /// <summary>The state after an event, or null when the event does not count in this state.</summary>
    public static AlertState? Next(AlertState from, AlertEvent happened) => (happened, from) switch
    {
        (Found, Open) => Due,
        (SoldOutAgain, Due or Sending) => Open,
        (Started, Due or Sending) => Sending,
        (Taken, Due or Sending) => Sent,
        (PutBack, Sending) => Due,
        (Refused, Due or Sending or Sent) => Failed,
        (GivenUp, Due or Sending) => Failed,
        _ => null,
    };

    /// <summary>The states in which an event counts.</summary>
    public static IReadOnlyList<AlertState> StatesFor(AlertEvent happened) =>
        [.. All.Where(from => Next(from, happened) is not null)];

    /// <summary>How long to leave it alone because its report may still come, as with a message about an order.</summary>
    public static TimeSpan? WaitForReport(AlertState state, DateTime stateAt, DateTime now) =>
        state is Sending && stateAt + NotificationRules.ReportWithin - now is var left && left > TimeSpan.Zero ? left : null;

    /// <summary>Whether it is deleted: open ones 6 months after she asked, the others 30 days after they ended.</summary>
    public static bool IsOver(AlertState state, DateTime askedAt, DateTime stateAt, DateTime now) => state switch
    {
        Open => askedAt <= AskedBefore(now),
        Sent or Failed => stateAt <= EndedBefore(now),
        _ => false,
    };

    public static DateTime AskedBefore(DateTime now) => now.AddMonths(-MonthsOpen);

    public static DateTime EndedBefore(DateTime now) => now.AddDays(-DaysAfterEnd);
}
