using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Settings.Governorates;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Addresses;

/// <summary>What the use cases that change her addresses share. They run in a transaction.</summary>
internal sealed class AddressBook(IAppDbContext db, ICurrentCustomer caller, ICustomerLocks locks)
{
    /// <summary>
    /// Everything she has now. Her row stays locked until the transaction ends, so two requests at once can neither pass
    /// the limit nor leave two defaults.
    /// </summary>
    public async Task<Result<HerAddresses>> OpenAsync(CancellationToken cancellationToken)
    {
        if (caller.Id is not { } id || await locks.LockAsync(id, cancellationToken) is not { MaySignIn: true })
        {
            return CustomerErrors.SessionEnded;
        }

        return new HerAddresses(id, await db.CustomerAddresses.Where(row => row.CustomerId == id).ToListAsync(cancellationToken));
    }

    /// <summary>Checks what she typed and that the shop delivers there now.</summary>
    public async Task<Result<AddressDetails>> CheckAsync(AddressInput typed, CancellationToken cancellationToken)
    {
        var details = AddressDetails.Create(
            typed.Label, typed.GovernorateId, typed.City, typed.Area, typed.Street, typed.Building, typed.Floor,
            typed.Apartment, typed.Landmark, typed.ExtraPhone);
        if (details.IsFailure)
        {
            return details;
        }

        return await db.Governorates.ServingShoppers().AnyAsync(row => row.Id == typed.GovernorateId, cancellationToken)
            ? details
            : SettingsErrors.GovernorateNotServed;
    }

    /// <summary>Saves, and answers with all her addresses, because a change of one can move the default.</summary>
    public async Task<Result<IReadOnlyList<AddressView>>> SaveAsync(int customerId, Language language, CancellationToken cancellationToken)
    {
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success(await db.ListAddressesAsync(customerId, language, cancellationToken));
    }
}

/// <summary>Whose they are, and all of them.</summary>
internal sealed record HerAddresses(int CustomerId, List<CustomerAddress> All)
{
    /// <summary>Null for an address of another customer, too.</summary>
    public CustomerAddress? Find(int id) => All.Find(address => address.Id == id);
}
