using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Customers.Addresses;

/// <summary>Deletes an address. After the default, the newest other one becomes the default.</summary>
public sealed record DeleteAddress(int Id, Language Language) : ICommand<IReadOnlyList<AddressView>>;

internal sealed class DeleteAddressHandler(IAppDbContext db, AddressBook book)
    : ICommandHandler<DeleteAddress, IReadOnlyList<AddressView>>
{
    public async Task<Result<IReadOnlyList<AddressView>>> HandleAsync(DeleteAddress command, CancellationToken cancellationToken)
    {
        var opened = await book.OpenAsync(cancellationToken);
        if (opened.IsFailure)
        {
            return opened.Error;
        }

        var hers = opened.Value;
        if (hers.Find(command.Id) is not { } address)
        {
            return CustomerErrors.AddressNotFound;
        }

        var next = address.DefaultWithout(hers.All);
        db.CustomerAddresses.Remove(address);
        await db.SaveChangesAsync(cancellationToken); // First the old default goes: the database never allows two.
        next?.MakeDefault(hers.All);
        return await book.SaveAsync(hers.CustomerId, command.Language, cancellationToken);
    }
}
