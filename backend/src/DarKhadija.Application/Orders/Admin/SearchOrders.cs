using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>The body of POST /orders/search. A read, but names and phones must not end up in an address (011, FR-009).</summary>
/// <param name="From">A day in Cairo.</param>
/// <param name="To">A day in Cairo, included.</param>
/// <param name="Q">An order number or its beginning, a whole phone, or names. The customer's and the recipient's both count.</param>
public sealed record SearchOrders(
    OrderStatus? Status = null, bool? Late = null, DateOnly? From = null, DateOnly? To = null, int? GovernorateId = null,
    string? Q = null, int Page = 1, int PageSize = 24) : IQuery<PagedList<AdminOrderRow>>;

/// <param name="IsLate">Pending for more than a day.</param>
/// <param name="CustomerName">Empty, like the recipient, after she deleted her account.</param>
/// <param name="Total">What was ordered, with shipping.</param>
public sealed record AdminOrderRow(
    int Id, string Number, OrderStatus Status, bool IsLate, DateTime PlacedAt, string? CustomerName, string? RecipientName,
    string? RecipientPhone, string GovernorateNameAr, string GovernorateNameEn, decimal Total);

internal sealed class SearchOrdersValidator : AbstractValidator<SearchOrders>
{
    public SearchOrdersValidator()
    {
        RuleFor(query => query.Status).IsInEnum();
        RuleFor(query => query.From).InclusiveBetween(OrderFilter.FirstDay, OrderFilter.LastDay);
        RuleFor(query => query.To).InclusiveBetween(OrderFilter.FirstDay, OrderFilter.LastDay);
        RuleFor(query => query.GovernorateId).GreaterThan(0);
        RuleFor(query => query.Q).MaximumLength(OrderFilter.MaxTextLength);
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class SearchOrdersHandler(IAppDbContext db, IClock clock) : IQueryHandler<SearchOrders, PagedList<AdminOrderRow>>
{
    public async Task<Result<PagedList<AdminOrderRow>>> HandleAsync(SearchOrders query, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        var filter = new OrderFilter(query.Status, query.Late, query.From, query.To, query.GovernorateId, query.Q);
        var page = await (
                from order in db.Orders.AsNoTracking().Matching(filter, db, now)
                join customer in db.Customers on order.CustomerId equals customer.Id
                orderby order.PlacedAt descending, order.Id descending
                select new
                {
                    order.Id,
                    order.Number,
                    order.Status,
                    order.PlacedAt,
                    CustomerName = customer.FullName,
                    order.RecipientName,
                    order.RecipientPhone,
                    order.GovernorateName,
                    order.Total,
                })
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);

        return new PagedList<AdminOrderRow>(
            [
                .. page.Items.Select(row => new AdminOrderRow(
                    row.Id, row.Number, row.Status, OrderPolicy.IsLate(row.Status, row.PlacedAt, now), row.PlacedAt, row.CustomerName,
                    row.RecipientName, row.RecipientPhone?.Value, row.GovernorateName.Ar, row.GovernorateName.En, row.Total)),
            ],
            page.Page, page.PageSize, page.Total);
    }
}
