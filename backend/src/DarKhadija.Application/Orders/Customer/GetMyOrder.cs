using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Customer;

/// <summary>One of her orders, as it was ordered (011, FR-008).</summary>
public sealed record GetMyOrder(string Number, Language Language) : IQuery<MyOrderView>;

/// <param name="Subtotal">Before the discount.</param>
/// <param name="Total">What was ordered, with shipping and less the discount.</param>
/// <param name="AmountToCollect">What she pays the courier: the total less what each returned line cost her, 0 once cancelled or returned.</param>
/// <param name="Note">What she wrote for the shop.</param>
/// <param name="Timeline">Each status it has had, the first one first.</param>
/// <param name="Discount">What the coupon took off the lines; 0 without one and for free shipping.</param>
/// <param name="CouponCode">Null when the order has no coupon.</param>
/// <param name="FreeShippingByCoupon">Her coupon paid for the delivery.</param>
public sealed record MyOrderView(
    string OrderNumber, OrderStatus Status, DateTime PlacedAt, IReadOnlyList<MyOrderItem> Items, MyOrderDelivery Delivery,
    int ItemsCount, decimal Subtotal, decimal ShippingFee, decimal Total, decimal AmountToCollect, string? Note,
    IReadOnlyList<MyOrderStep> Timeline, bool CanCancel, decimal Discount, string? CouponCode, bool FreeShippingByCoupon)
{
    /// <summary>She is never told who changed it, a note of the staff, or their reason for cancelling.</summary>
    internal static MyOrderView Of(Order order, Language language)
    {
        var english = language == Language.En;
        return new MyOrderView(
            order.Number, order.Status, order.PlacedAt,
            [
                .. order.Items.OrderBy(item => item.Id).Select(item => new MyOrderItem(
                    item.VariantId, item.ProductName.In(language), english ? item.ColorNameEn : item.ColorNameAr, item.SizeCode,
                    item.ImageUrl, item.UnitPrice, item.Quantity, item.LineTotal, item.ReturnedAt is not null,
                    item.Discount)),
            ],
            new MyOrderDelivery(
                order.RecipientName, order.RecipientPhone?.Value, order.GovernorateName.In(language), order.City, order.Area,
                order.Street, order.Building, order.Floor, order.Apartment, order.Landmark, order.ExtraPhone?.Value),
            order.Items.Sum(item => item.Quantity), order.Subtotal, order.ShippingFee, order.Total, order.AmountToCollect,
            order.CustomerNote,
            [
                .. order.History.Where(entry => entry.FromStatus != entry.ToStatus).OrderBy(entry => entry.Id)
                    .Select(entry => new MyOrderStep(entry.ToStatus, entry.CreatedAt)),
            ],
            OrderTransitions.IsAllowed(order.Status, OrderStatus.Cancelled, OrderActorType.Customer),
            order.Discount, order.CouponCode, order.CouponType is CouponType.FreeShipping);
    }
}

/// <param name="ImageUrl">The picture she saw in her bag, also when the product has lost it since.</param>
/// <param name="LineTotal">Before the discount.</param>
/// <param name="Returned">It came back whole and is no longer part of what she pays.</param>
/// <param name="Discount">Its share of the order's.</param>
public sealed record MyOrderItem(
    int VariantId, string Name, string? Color, string? Size, string? ImageUrl, decimal UnitPrice, int Quantity, decimal LineTotal,
    bool Returned, decimal Discount);

/// <summary>Who receives it and where. She may have named someone else.</summary>
public sealed record MyOrderDelivery(
    string? RecipientName, string? RecipientPhone, string Governorate, string? City, string? Area, string? Street, string? Building,
    string? Floor, string? Apartment, string? Landmark, string? ExtraPhone);

public sealed record MyOrderStep(OrderStatus Status, DateTime At);

internal sealed class GetMyOrderHandler(IAppDbContext db, ICurrentCustomer caller) : IQueryHandler<GetMyOrder, MyOrderView>
{
    public async Task<Result<MyOrderView>> HandleAsync(GetMyOrder query, CancellationToken cancellationToken)
    {
        if (caller.Id is not { } id)
        {
            return CustomerErrors.SessionEnded;
        }

        var order = await db.Orders.AsNoTracking().Include(found => found.Items).Include(found => found.History)
            .SingleOrDefaultAsync(found => found.CustomerId == id && found.Number == query.Number, cancellationToken);
        return order is null ? OrderErrors.NotFound : MyOrderView.Of(order, query.Language);
    }
}
