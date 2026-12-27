using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions;

/// <summary>Holds alerts that a size is back until the transaction ends (016). Where a customer is locked too, she comes first.</summary>
public interface IAlertLocks
{
    /// <summary>
    /// What a number waits for. Nobody adds to it meanwhile, so it never waits twice for one size or for more than
    /// <see cref="BackInStockAlert.MaxPerPhone"/>.
    /// </summary>
    Task<IReadOnlyList<BackInStockAlert>> HoldAsync(PhoneNumber phone, CancellationToken cancellationToken);

    /// <summary>Which of these are still open and nobody else's. One that another server holds is left to it.</summary>
    Task<IReadOnlyList<int>> TakeOpenAsync(IReadOnlyCollection<int> ids, CancellationToken cancellationToken);
}
