using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Customers.Addresses;

public sealed record ListAddresses(Language Language) : IQuery<IReadOnlyList<AddressView>>;

internal sealed class ListAddressesHandler(IAppDbContext db, ICurrentCustomer caller)
    : IQueryHandler<ListAddresses, IReadOnlyList<AddressView>>
{
    public async Task<Result<IReadOnlyList<AddressView>>> HandleAsync(ListAddresses query, CancellationToken cancellationToken) =>
        caller.Id is { } id
            ? Result.Success(await db.ListAddressesAsync(id, query.Language, cancellationToken))
            : CustomerErrors.SessionEnded;
}
