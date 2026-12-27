using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>One order with everything about it (011, FR-009).</summary>
public sealed record GetOrder(int Id) : IQuery<AdminOrderView>;

/// <param name="IsLate">Pending for more than a day.</param>
/// <param name="Version">Sent back with every change, which is refused if the order changed since.</param>
/// <param name="AllowedStatuses">What can be chosen next, the usual step first. Returned is reached only by returning lines.</param>
/// <param name="CanCorrectDelivery">Until the parcel leaves.</param>
/// <param name="Customer">Null after she deleted her account.</param>
/// <param name="Subtotal">Before the discount.</param>
/// <param name="Total">What was ordered, with shipping and less the discount.</param>
/// <param name="AmountToCollect">What the courier takes: the total less what each returned line cost her, 0 once cancelled or returned.</param>
/// <param name="CustomerNote">What she wrote for the shop.</param>
/// <param name="AdminNote">Between the staff. She never sees it.</param>
/// <param name="ErasedAt">When she deleted her account, and with it every personal field here.</param>
/// <param name="History">Everything that happened to it, the first thing first.</param>
/// <param name="Discount">What the coupon took off the lines; 0 without one and for free shipping.</param>
/// <param name="ShippingDiscount">The fee she does not pay because of a free-shipping coupon.</param>
/// <param name="Coupon">Null when the order has none.</param>
/// <param name="Notifications">The WhatsApp messages about its steps, the first one first. Orders from before 016 have none.</param>
public sealed record AdminOrderView(
    int Id, string Number, OrderStatus Status, bool IsLate, DateTime PlacedAt, string Version,
    IReadOnlyList<OrderStatus> AllowedStatuses, bool CanCorrectDelivery, AdminOrderCustomer? Customer, AdminOrderDelivery Delivery,
    IReadOnlyList<AdminOrderItem> Items, decimal Subtotal, decimal ShippingFee, decimal Total, decimal AmountToCollect,
    CancelReason? CancelReason, string? CustomerNote, string? AdminNote, DateTime? ErasedAt, IReadOnlyList<AdminOrderEvent> History,
    decimal Discount, decimal ShippingDiscount, AdminOrderCoupon? Coupon, IReadOnlyList<AdminOrderNotification> Notifications)
{
    /// <summary>As it is saved now. A change answers with this too.</summary>
    internal static async Task<Result<AdminOrderView>> ReadAsync(
        IAppDbContext db, int id, DateTime now, CancellationToken cancellationToken)
    {
        var order = await db.Orders.AsNoTracking().Include(found => found.Items).Include(found => found.History)
            .SingleOrDefaultAsync(found => found.Id == id, cancellationToken);
        if (order is null)
        {
            return OrderErrors.NotFound;
        }

        var customer = await db.Customers.Where(found => found.Id == order.CustomerId && found.DeletedAt == null)
            .Select(found => new { found.Id, found.FullName, found.Phone, found.IsBlocked }).SingleOrDefaultAsync(cancellationToken);
        var messages = await db.OrderNotifications.AsNoTracking().Where(row => row.OrderId == id)
            .OrderBy(row => row.Id).ToListAsync(cancellationToken);
        var names = await db.ListNamesAsync([.. order.History.Select(entry => entry.AdminUserId).Distinct()], cancellationToken);
        return new AdminOrderView(
            order.Id, order.Number, order.Status, order.IsLate(now), order.PlacedAt, Convert.ToHexString(order.RowVersion),
            OrderTransitions.Next(order.Status, OrderActorType.Admin), order.CanCorrectDelivery,
            customer is null ? null : new AdminOrderCustomer(customer.Id, customer.FullName, customer.Phone?.Value, customer.IsBlocked),
            AdminOrderDelivery.Of(order), [.. order.Items.OrderBy(item => item.Id).Select(AdminOrderItem.Of)],
            order.Subtotal, order.ShippingFee, order.Total, order.AmountToCollect, order.CancelReason, order.CustomerNote,
            order.AdminNote, order.ErasedAt,
            [
                .. order.History.OrderBy(entry => entry.Id).Select(entry => new AdminOrderEvent(
                    entry.Id, entry.Kind, entry.FromStatus, entry.ToStatus, entry.CreatedAt, entry.ActorType,
                    names.NameOf(entry.AdminUserId), entry.Note, entry.ChangedFields?.Split(',') ?? [])),
            ],
            order.Discount, order.ShippingDiscount, AdminOrderCoupon.Of(order),
            [
                .. messages.Select(row => new AdminOrderNotification(
                    row.Type, row.State, row.StateAt, row.Failure,
                    OrderNotification.CheckSendingAgain(row.State, isNewest: row == messages[^1] && customer is not null).IsSuccess)),
            ]);
    }
}

/// <param name="Id">Leads to her page (015).</param>
public sealed record AdminOrderCustomer(int Id, string? Name, string? Phone, bool IsBlocked);

/// <summary>The coupon as it was when she ordered. The staff may have changed it since.</summary>
/// <param name="Code">The one she typed. Of a batch it is one of many.</param>
/// <param name="Value">A percentage or pounds. Null for free shipping.</param>
public sealed record AdminOrderCoupon(int Id, string Code, CouponType Type, decimal? Value)
{
    internal static AdminOrderCoupon? Of(Order order) => order is { CouponId: { } id, CouponCode: { } code, CouponType: { } type }
        ? new AdminOrderCoupon(id, code, type, order.CouponValue)
        : null;
}

/// <param name="HasOtherRecipient">The parcel goes to another name or phone than the customer's own.</param>
public sealed record AdminOrderDelivery(
    string? RecipientName, string? RecipientPhone, bool HasOtherRecipient, int GovernorateId, string GovernorateNameAr,
    string GovernorateNameEn, string? City, string? Area, string? Street, string? Building, string? Floor, string? Apartment,
    string? Landmark, string? ExtraPhone)
{
    internal static AdminOrderDelivery Of(Order order) => new(
        order.RecipientName, order.RecipientPhone?.Value, order.HasOtherRecipient, order.GovernorateId, order.GovernorateName.Ar,
        order.GovernorateName.En, order.City, order.Area, order.Street, order.Building, order.Floor, order.Apartment, order.Landmark,
        order.ExtraPhone?.Value);
}

/// <summary>As it was ordered. The product may have another name or price since, or be gone.</summary>
/// <param name="ReturnedAt">The whole line came back.</param>
/// <param name="Restocked">Its pieces went back into stock when it was returned.</param>
/// <param name="LineTotal">Before the discount.</param>
/// <param name="Discount">Its share of the order's. A returned line lowers the amount by the line total less this.</param>
public sealed record AdminOrderItem(
    int Id, int ProductId, string Sku, string ProductNameAr, string ProductNameEn, string? ColorNameAr, string? ColorNameEn,
    string? SizeCode, string? ImageUrl, decimal UnitPrice, int Quantity, decimal LineTotal, DateTime? ReturnedAt, bool Restocked,
    decimal Discount)
{
    internal static AdminOrderItem Of(OrderItem item) => new(
        item.Id, item.ProductId, item.Sku, item.ProductName.Ar, item.ProductName.En, item.ColorNameAr, item.ColorNameEn,
        item.SizeCode, item.ImageUrl, item.UnitPrice, item.Quantity, item.LineTotal, item.ReturnedAt, item.Restocked, item.Discount);
}

/// <param name="ToStatus">The status after it, also when it did not change.</param>
/// <param name="AdminName">Null when it was the customer.</param>
/// <param name="ChangedFields">The delivery fields that were corrected, named as in <see cref="AdminOrderDelivery"/>.</param>
public sealed record AdminOrderEvent(
    int Id, OrderEventKind Kind, OrderStatus? FromStatus, OrderStatus ToStatus, DateTime CreatedAt, OrderActorType ActorType,
    string? AdminName, string? Note, IReadOnlyList<string> ChangedFields);

/// <summary>A WhatsApp message about a step of the order (016).</summary>
/// <param name="Type">Which step: Placed, Confirmed, Shipped, Delivered or Cancelled.</param>
/// <param name="State">Arrived means that it is on her phone. Whether she read it is not known.</param>
/// <param name="At">Since when.</param>
/// <param name="Failure">With Failed: NoWhatsApp, Refused or GivenUp.</param>
/// <param name="CanResend">It failed, and the order has not moved on since.</param>
public sealed record AdminOrderNotification(
    OrderNotificationType Type, NotificationState State, DateTime At, NotificationFailure? Failure, bool CanResend);

internal sealed class GetOrderHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetOrder, AdminOrderView>
{
    public Task<Result<AdminOrderView>> HandleAsync(GetOrder query, CancellationToken cancellationToken) =>
        AdminOrderView.ReadAsync(db, query.Id, clock.UtcNow, cancellationToken);
}
