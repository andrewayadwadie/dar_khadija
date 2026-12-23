using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Customers.Addresses;

/// <summary>Checkout (011) starts with this address from now on.</summary>
public sealed record SetDefaultAddress(int Id, Language Language) : ICommand<IReadOnlyList<AddressView>>;

internal sealed class SetDefaultAddressHandler(IAppDbContext db, AddressBook book)
    : ICommandHandler<SetDefaultAddress, IReadOnlyList<AddressView>>
{
    public async Task<Result<IReadOnlyList<AddressView>>> HandleAsync(SetDefaultAddress command, CancellationToken cancellationToken)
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

        if (!address.IsDefault)
        {
            // First the old default loses its mark: the database never allows two, even for a moment.
            hers.All.ForEach(other => other.GiveUpDefault());
            await db.SaveChangesAsync(cancellationToken);
            address.MakeDefault(hers.All);
        }

        return await book.SaveAsync(hers.CustomerId, command.Language, cancellationToken);
    }
}
