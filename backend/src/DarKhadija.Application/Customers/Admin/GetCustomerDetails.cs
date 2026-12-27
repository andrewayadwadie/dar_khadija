using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Admin;

/// <summary>What only the Owner and Managers may see of a customer (015, FR-002).</summary>
public sealed record GetCustomerDetails(int Id) : IQuery<AdminCustomerDetails>;

/// <param name="Orders">Every order she placed. The three after it are parts of it.</param>
/// <param name="Returned">Orders that came back as a whole.</param>
/// <param name="TotalSpent">Delivered revenue: without delivery fees and what came back.</param>
/// <param name="Block">Null while she is not blocked. She is never told the reason.</param>
public sealed record AdminCustomerDetails(
    string? Email, Gender Gender, DateOnly DateOfBirth, Language Locale, DateTime RegisteredAt, DateTime LastSignInAt, int Orders,
    int Delivered, int Cancelled, int Returned, decimal TotalSpent, AdminCustomerBlock? Block)
{
    /// <summary>As it is saved now. Blocking and unblocking answer with this too.</summary>
    internal static async Task<Result<AdminCustomerDetails>> ReadAsync(IAppDbContext db, int id, CancellationToken cancellationToken)
    {
        var found = await db.Customers.AsNoTracking().WithAccount().Where(customer => customer.Id == id).WithOrders(db)
            .SingleOrDefaultAsync(cancellationToken);
        if (found is null)
        {
            return CustomerErrors.NotFound;
        }

        var customer = found.Customer;
        var byStatus = await db.Orders.Where(order => order.CustomerId == id).GroupBy(order => order.Status)
            .Select(orders => new { orders.Key, Count = orders.Count() })
            .ToDictionaryAsync(orders => orders.Key, orders => orders.Count, cancellationToken);
        var names = await db.ListNamesAsync([customer.BlockedByAdminId], cancellationToken);
        return new AdminCustomerDetails(
            customer.Email?.Value, customer.Gender!.Value, customer.DateOfBirth!.Value, customer.PreferredLocale, customer.CreatedAt,
            customer.LastLoginAt, found.Orders, byStatus.GetValueOrDefault(OrderStatus.Delivered),
            byStatus.GetValueOrDefault(OrderStatus.Cancelled), byStatus.GetValueOrDefault(OrderStatus.Returned), found.TotalSpent,
            customer.IsBlocked
                ? new AdminCustomerBlock(customer.BlockReason!, names.NameOf(customer.BlockedByAdminId)!, customer.BlockedAt!.Value)
                : null);
    }
}

/// <param name="By">The name of the admin.</param>
public sealed record AdminCustomerBlock(string Reason, string By, DateTime At);

internal sealed class GetCustomerDetailsHandler(IAppDbContext db) : IQueryHandler<GetCustomerDetails, AdminCustomerDetails>
{
    public Task<Result<AdminCustomerDetails>> HandleAsync(GetCustomerDetails query, CancellationToken cancellationToken) =>
        AdminCustomerDetails.ReadAsync(db, query.Id, cancellationToken);
}
