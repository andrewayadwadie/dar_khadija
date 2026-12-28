using System.Globalization;

namespace DarKhadija.Application.Notifications;

public enum MarkKind
{
    /// <summary>A message about an order.</summary>
    Order,

    /// <summary>A size is back.</summary>
    Alert,

    /// <summary>A code to sign in or to confirm something with.</summary>
    Code,
}

/// <summary>
/// What goes along with a message and comes back in Meta's reports about it (016): "order:{id}:{try}", "alert:{id}" or
/// "code:{time}". So a report finds its message also when the answer with Meta's own id was lost.
/// </summary>
/// <param name="Id">Of the row, or for a code the moment it was sent in milliseconds since 1970: codes are kept nowhere.</param>
/// <param name="Try">Of a message about an order; 0 for the others.</param>
public readonly record struct MessageMark(MarkKind Kind, long Id, byte Try = 0)
{
    public static MessageMark ForOrder(int notificationId, byte @try) => new(MarkKind.Order, notificationId, @try);

    public static MessageMark ForAlert(int alertId) => new(MarkKind.Alert, alertId);

    public static MessageMark ForCode(DateTime sentAt) => new(MarkKind.Code, new DateTimeOffset(sentAt).ToUnixTimeMilliseconds());

    /// <returns>Null for a mark this shop never made.</returns>
    public static MessageMark? Read(string? text) => text?.Split(':') switch
    {
        ["order", var id, var @try] when IdOf(id) is { } known && byte.TryParse(@try, NumberStyles.None, CultureInfo.InvariantCulture, out var count)
            => ForOrder(known, count),
        ["alert", var id] when IdOf(id) is { } known => ForAlert(known),
        ["code", var time] when long.TryParse(time, NumberStyles.None, CultureInfo.InvariantCulture, out var milliseconds)
            => new MessageMark(MarkKind.Code, milliseconds),
        _ => null,
    };

    public override string ToString() => Kind switch
    {
        MarkKind.Order => string.Create(CultureInfo.InvariantCulture, $"order:{Id}:{Try}"),
        MarkKind.Alert => string.Create(CultureInfo.InvariantCulture, $"alert:{Id}"),
        _ => string.Create(CultureInfo.InvariantCulture, $"code:{Id}"),
    };

    private static int? IdOf(string text) => int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out var id) ? id : null;
}
