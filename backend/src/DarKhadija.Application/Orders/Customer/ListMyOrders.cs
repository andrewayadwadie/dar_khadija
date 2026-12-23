using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Customer;

/// <summary>Her orders, the newest first (011, FR-008).</summary>
public sealed record ListMyOrders(int Page) : IQuery<PagedList<MyOrderListItem>>
{
    public const int PageSize = 10;
}

/// <param name="Total">What was ordered, with shipping, also when a part came back or it was cancelled.</param>
/// <param name="ItemsCount">Pieces, not lines.</param>
/// <param name="Images">One picture for each line that has one, in the order of the lines.</param>
public sealed record MyOrderListItem(
    string OrderNumber, OrderStatus Status, DateTime PlacedAt, decimal Total, int ItemsCount, IReadOnlyList<string> Images);

internal sealed class ListMyOrdersValidator : AbstractValidator<ListMyOrders>
{
    public ListMyOrdersValidator() => RuleFor(query => query.Page).ValidPage();
}

internal sealed class ListMyOrdersHandler(IAppDbContext db, ICurrentCustomer caller) : IQueryHandler<ListMyOrders, PagedList<MyOrderListItem>>
{
    public async Task<Result<PagedList<MyOrderListItem>>> HandleAsync(ListMyOrders query, CancellationToken cancellationToken)
    {
        if (caller.Id is not { } id)
        {
            return CustomerErrors.SessionEnded;
        }

        return await db.Orders.AsNoTracking()
            .Where(order => order.CustomerId == id)
            .OrderByDescending(order => order.PlacedAt).ThenByDescending(order => order.Id)
            .Select(order => new MyOrderListItem(
                order.Number, order.Status, order.PlacedAt, order.Total, order.Items.Sum(item => item.Quantity),
                order.Items.Where(item => item.ImageUrl != null).OrderBy(item => item.Id).Select(item => item.ImageUrl!).ToList()))
            .ToPageAsync(query.Page, ListMyOrders.PageSize, cancellationToken);
    }
}
