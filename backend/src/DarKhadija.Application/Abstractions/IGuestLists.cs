using DarKhadija.Domain.Shopping;

namespace DarKhadija.Application.Abstractions;

/// <summary>What a sign-in does to whole lists. Everything else goes through the stores, one change at a time.</summary>
public interface IGuestLists
{
    /// <summary>
    /// Makes this the customer's bag, inside the transaction that holds her row (<see cref="Auth.ICustomerLocks"/>).
    /// It has every line she already had.
    /// </summary>
    Task SaveMergedCartAsync(int customerId, StoredCart merged, CancellationToken cancellationToken);

    /// <summary>Deletes the guest's bag and favourites.</summary>
    Task DeleteAsync(ShopperId guest);
}
