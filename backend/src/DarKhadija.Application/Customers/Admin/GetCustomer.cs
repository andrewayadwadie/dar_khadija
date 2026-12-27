using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Admin;

/// <summary>What everyone who works on orders may see of a customer (015, FR-002a). The rest is <see cref="GetCustomerDetails"/>.</summary>
public sealed record GetCustomer(int Id) : IQuery<AdminCustomerView>;

/// <param name="OpenOrders">Not at an end yet. The admin is told before blocking her.</param>
/// <param name="Addresses">The default first, then the newest.</param>
public sealed record AdminCustomerView(
    int Id, string Name, string Phone, bool IsBlocked, int OpenOrders, IReadOnlyList<AdminCustomerAddress> Addresses);

public sealed record AdminCustomerAddress(
    int Id, string? Label, string GovernorateNameAr, string GovernorateNameEn, string City, string? Area, string Street,
    string Building, string? Floor, string? Apartment, string? Landmark, string? ExtraPhone, bool IsDefault);

internal sealed class GetCustomerHandler(IAppDbContext db) : IQueryHandler<GetCustomer, AdminCustomerView>
{
    public async Task<Result<AdminCustomerView>> HandleAsync(GetCustomer query, CancellationToken cancellationToken)
    {
        var customer = await db.Customers.AsNoTracking().WithAccount().Where(found => found.Id == query.Id)
            .Select(found => new
            {
                found.FullName,
                found.Phone,
                found.IsBlocked,
                OpenOrders = db.Orders.Count(order => order.CustomerId == found.Id && OrderPolicy.OpenStatuses.Contains(order.Status)),
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (customer is null)
        {
            return CustomerErrors.NotFound;
        }

        var addresses = await (
            from address in db.CustomerAddresses.AsNoTracking()
            join governorate in db.Governorates on address.GovernorateId equals governorate.Id
            where address.CustomerId == query.Id
            orderby address.IsDefault descending, address.Id descending
            select new { address, governorate.Name }).ToListAsync(cancellationToken);
        return new AdminCustomerView(
            query.Id, customer.FullName!, customer.Phone!.Value, customer.IsBlocked, customer.OpenOrders,
            addresses.ConvertAll(row => new AdminCustomerAddress(
                row.address.Id, row.address.Label, row.Name.Ar, row.Name.En, row.address.City, row.address.Area, row.address.Street,
                row.address.Building, row.address.Floor, row.address.Apartment, row.address.Landmark, row.address.ExtraPhone?.Value,
                row.address.IsDefault)));
    }
}
