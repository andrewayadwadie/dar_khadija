using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Addresses;

/// <summary>One of her addresses, with the name of its governorate in one language.</summary>
/// <param name="Deliverable">False while the shop does not deliver to the governorate.</param>
public sealed record AddressView(
    int Id, string? Label, int GovernorateId, string Governorate, string City, string? Area, string Street, string Building,
    string? Floor, string? Apartment, string? Landmark, string? ExtraPhone, bool IsDefault, bool Deliverable);

/// <summary>An address as she typed it. It is checked by <see cref="AddressDetails"/>.</summary>
public sealed record AddressInput(
    int GovernorateId, string City, string Street, string Building, string? Label = null, string? Area = null,
    string? Floor = null, string? Apartment = null, string? Landmark = null, string? ExtraPhone = null)
{
    internal Result<AddressDetails> Check() =>
        AddressDetails.Create(Label, GovernorateId, City, Area, Street, Building, Floor, Apartment, Landmark, ExtraPhone);
}

internal static class AddressQueries
{
    /// <summary>All of them, as there are at most ten: the default first, then the newest.</summary>
    public static async Task<IReadOnlyList<AddressView>> ListAddressesAsync(
        this IAppDbContext db, int customerId, Language language, CancellationToken cancellationToken)
    {
        var rows = await (
            from address in db.CustomerAddresses.AsNoTracking()
            join governorate in db.Governorates on address.GovernorateId equals governorate.Id
            where address.CustomerId == customerId
            orderby address.IsDefault descending, address.Id descending
            select new { address, governorate.Name, governorate.IsActive }).ToListAsync(cancellationToken);

        return
        [
            .. rows.Select(row => new AddressView(
                row.address.Id, row.address.Label, row.address.GovernorateId, row.Name.In(language), row.address.City,
                row.address.Area, row.address.Street, row.address.Building, row.address.Floor, row.address.Apartment,
                row.address.Landmark, row.address.ExtraPhone?.Value, row.address.IsDefault, row.IsActive)),
        ];
    }
}
