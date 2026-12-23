using DarKhadija.Domain.Customers;

namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>
/// Reads a customer and holds her row until the transaction ends. Whatever starts, renews or ends her sessions, or
/// merges her lists, locks her first.
/// </summary>
public interface ICustomerLocks
{
    Task<Customer?> LockAsync(int customerId, CancellationToken cancellationToken);
}
