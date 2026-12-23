using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Customers.Addresses;

/// <summary>Saves another address, the default when it is her first.</summary>
public sealed record CreateAddress(AddressInput Address, Language Language) : ICommand<IReadOnlyList<AddressView>>;

internal sealed class CreateAddressHandler(IAppDbContext db, AddressBook book)
    : ICommandHandler<CreateAddress, IReadOnlyList<AddressView>>
{
    public async Task<Result<IReadOnlyList<AddressView>>> HandleAsync(CreateAddress command, CancellationToken cancellationToken)
    {
        var details = await book.CheckAsync(command.Address, cancellationToken);
        if (details.IsFailure)
        {
            return details.Error;
        }

        var opened = await book.OpenAsync(cancellationToken);
        if (opened.IsFailure)
        {
            return opened.Error;
        }

        var hers = opened.Value;
        var added = CustomerAddress.Add(hers.All, hers.CustomerId, details.Value);
        if (added.IsFailure)
        {
            return added.Error;
        }

        db.CustomerAddresses.Add(added.Value);
        return await book.SaveAsync(hers.CustomerId, command.Language, cancellationToken);
    }
}
