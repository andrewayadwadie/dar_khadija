using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Customers.Addresses;

/// <summary>Replaces the whole address. Whether it is the default stays as it was.</summary>
public sealed record UpdateAddress(int Id, AddressInput Address, Language Language) : ICommand<IReadOnlyList<AddressView>>;

internal sealed class UpdateAddressHandler(AddressBook book) : ICommandHandler<UpdateAddress, IReadOnlyList<AddressView>>
{
    public async Task<Result<IReadOnlyList<AddressView>>> HandleAsync(UpdateAddress command, CancellationToken cancellationToken)
    {
        var opened = await book.OpenAsync(cancellationToken);
        if (opened.IsFailure)
        {
            return opened.Error;
        }

        if (opened.Value.Find(command.Id) is not { } address)
        {
            return CustomerErrors.AddressNotFound;
        }

        var details = await book.CheckAsync(command.Address, cancellationToken);
        if (details.IsFailure)
        {
            return details.Error;
        }

        address.Change(details.Value);
        return await book.SaveAsync(address.CustomerId, command.Language, cancellationToken);
    }
}
