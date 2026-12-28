using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.BackInStock;

/// <summary>The rules of <see cref="BackInStockAlert"/> as queries; tests compare the two.</summary>
internal static class AlertSelection
{
    /// <summary>What this number waits for, also what is on its way to it.</summary>
    public static IQueryable<BackInStockAlert> WaitingFor(this IQueryable<BackInStockAlert> alerts, PhoneNumber phone)
    {
        var waiting = BackInStockAlert.WaitingStates;
        return alerts.Where(alert => alert.Phone == phone && waiting.Contains(alert.State));
    }

    /// <summary>The same as <see cref="BackInStockAlert.IsOver"/>.</summary>
    public static IQueryable<BackInStockAlert> WhichAreOver(this IQueryable<BackInStockAlert> alerts, DateTime now)
    {
        var (asked, ended) = (BackInStockAlert.AskedBefore(now), BackInStockAlert.EndedBefore(now));
        return alerts.Where(alert => (alert.State == AlertState.Open && alert.AskedAt <= asked)
            || ((alert.State == AlertState.Sent || alert.State == AlertState.Failed) && alert.StateAt <= ended));
    }
}
