using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Promotions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Admin;

/// <summary>The coupons one customer used, the newest use first (015, FR-002). An order she cancelled is no use.</summary>
public sealed record ListCustomerCoupons(int Id, int Page, int PageSize) : IQuery<PagedList<CustomerCouponUse>>;

/// <param name="Code">The one she typed. Of a batch it is one of many.</param>
/// <param name="Discount">What it took off when she ordered, for free shipping the fee she did not pay.</param>
public sealed record CustomerCouponUse(
    int CouponId, string Code, int OrderId, string OrderNumber, DateTime PlacedAt, OrderStatus Status, decimal Discount);

internal sealed class ListCustomerCouponsValidator : AbstractValidator<ListCustomerCoupons>
{
    public ListCustomerCouponsValidator()
    {
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class ListCustomerCouponsHandler(IAppDbContext db) : IQueryHandler<ListCustomerCoupons, PagedList<CustomerCouponUse>>
{
    public async Task<Result<PagedList<CustomerCouponUse>>> HandleAsync(ListCustomerCoupons query, CancellationToken cancellationToken)
    {
        if (!await db.Customers.WithAccount().AnyAsync(customer => customer.Id == query.Id, cancellationToken))
        {
            return CustomerErrors.NotFound;
        }

        return await db.Orders.AsNoTracking().UsesBy(query.Id)
            .OrderByDescending(order => order.PlacedAt).ThenByDescending(order => order.Id)
            .Select(order => new CustomerCouponUse(
                order.CouponId!.Value, order.CouponCode!, order.Id, order.Number, order.PlacedAt, order.Status,
                order.Discount + order.ShippingDiscount))
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);
    }
}
