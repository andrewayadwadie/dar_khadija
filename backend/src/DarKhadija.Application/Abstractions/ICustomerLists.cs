namespace DarKhadija.Application.Abstractions;

/// <summary>What the deletion of an account does to her bag and favourites. Everything else goes through the stores.</summary>
public interface ICustomerLists
{
    /// <summary>Inside the transaction that holds her row (<see cref="Auth.ICustomerLocks"/>).</summary>
    Task DeleteAsync(int customerId, CancellationToken cancellationToken);
}
