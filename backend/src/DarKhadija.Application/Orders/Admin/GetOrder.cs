using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>One order with everything about it (011, FR-009).</summary>
public sealed record GetOrder(int Id) : IQuery<AdminOrderView>;

/// <param name="IsLate">Pending for more than a day.</param>
/// <param name="Version">Sent back with every change, which is refused if the order changed since.</param>
/// <param name="AllowedStatuses">What can be chosen next, the usual step first. Returned is reached only by returning lines.</param>
/// <param name="CanCorrectDelivery">Until the parcel leaves.</param>
/// <param name="Customer">Null after she deleted her account.</param>
/// <param name="Total">What was ordered, with shipping.</param>
/// <param name="AmountToCollect">What the courier takes: the total less each returned line, 0 once cancelled or returned.</param>
/// <param name="CustomerNote">What she wrote for the shop.</param>
/// <param name="AdminNote">Between the staff. She never sees it.</param>
/// <param name="ErasedAt">When she deleted her account, and with it every personal field here.</param>
/// <param name="History">Everything that happened to it, the first thing first.</param>
public sealed record AdminOrderView(
    int Id, string Number, OrderStatus Status, bool IsLate, DateTime PlacedAt, string Version,
    IReadOnlyList<OrderStatus> AllowedStatuses, bool CanCorrectDelivery, AdminOrderCustomer? Customer, AdminOrderDelivery Delivery,
    IReadOnlyList<AdminOrderItem> Items, decimal Subtotal, decimal ShippingFee, decimal Total, decimal AmountToCollect,
    CancelReason? CancelReason, string? CustomerNote, string? AdminNote, DateTime? ErasedAt, IReadOnlyList<AdminOrderEvent> History)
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
            .Select(found => new { found.FullName, found.Phone }).SingleOrDefaultAsync(cancellationToken);
        var names = await db.ListNamesAsync([.. order.History.Select(entry => entry.AdminUserId).Distinct()], cancellationToken);
        return new AdminOrderView(
            order.Id, order.Number, order.Status, order.IsLate(now), order.PlacedAt, Convert.ToHexString(order.RowVersion),
            OrderTransitions.Next(order.Status, OrderActorType.Admin), order.CanCorrectDelivery,
            customer is null ? null : new AdminOrderCustomer(customer.FullName, customer.Phone?.Value),
            AdminOrderDelivery.Of(order), [.. order.Items.OrderBy(item => item.Id).Select(AdminOrderItem.Of)],
            order.Subtotal, order.ShippingFee, order.Total, order.AmountToCollect, order.CancelReason, order.CustomerNote,
            order.AdminNote, order.ErasedAt,
            [
                .. order.History.OrderBy(entry => entry.Id).Select(entry => new AdminOrderEvent(
                    entry.Id, entry.Kind, entry.FromStatus, entry.ToStatus, entry.CreatedAt, entry.ActorType,
                    names.NameOf(entry.AdminUserId), entry.Note, entry.ChangedFields?.Split(',') ?? [])),
            ]);
    }
}

public sealed record AdminOrderCustomer(string? Name, string? Phone);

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
public sealed record AdminOrderItem(
    int Id, int ProductId, string Sku, string ProductNameAr, string ProductNameEn, string? ColorNameAr, string? ColorNameEn,
    string? SizeCode, string? ImageUrl, decimal UnitPrice, int Quantity, decimal LineTotal, DateTime? ReturnedAt, bool Restocked)
{
    internal static AdminOrderItem Of(OrderItem item) => new(
        item.Id, item.ProductId, item.Sku, item.ProductName.Ar, item.ProductName.En, item.ColorNameAr, item.ColorNameEn,
        item.SizeCode, item.ImageUrl, item.UnitPrice, item.Quantity, item.LineTotal, item.ReturnedAt, item.Restocked);
}

/// <param name="ToStatus">The status after it, also when it did not change.</param>
/// <param name="AdminName">Null when it was the customer.</param>
/// <param name="ChangedFields">The delivery fields that were corrected, named as in <see cref="AdminOrderDelivery"/>.</param>
public sealed record AdminOrderEvent(
    int Id, OrderEventKind Kind, OrderStatus? FromStatus, OrderStatus ToStatus, DateTime CreatedAt, OrderActorType ActorType,
    string? AdminName, string? Note, IReadOnlyList<string> ChangedFields);

internal sealed class GetOrderHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetOrder, AdminOrderView>
{
    public Task<Result<AdminOrderView>> HandleAsync(GetOrder query, CancellationToken cancellationToken) =>
        AdminOrderView.ReadAsync(db, query.Id, clock.UtcNow, cancellationToken);
}
