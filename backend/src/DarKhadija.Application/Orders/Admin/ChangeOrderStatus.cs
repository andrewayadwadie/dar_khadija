using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Notifications;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using FluentValidation;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>The body of PATCH /orders/{id}/status.</summary>
/// <param name="Status">One of the order's allowedStatuses.</param>
/// <param name="CancelReason">For Cancelled: NoAnswer, CustomerAsked, OutOfStock, Suspicious or StaffOther.</param>
/// <param name="Note">For the staff. The customer never sees it.</param>
public sealed record ChangeOrderStatusBody(OrderStatus Status, string Version, CancelReason? CancelReason = null, string? Note = null)
{
    public ChangeOrderStatus ToCommand(int id) => new(id, Status, CancelReason, Note, Version);
}

/// <summary>Takes an order one step on, or cancels it and puts its pieces back (011, FR-006, FR-007).</summary>
public sealed record ChangeOrderStatus(int Id, OrderStatus Status, CancelReason? CancelReason, string? Note, string Version)
    : ICommand<AdminOrderView>, IPublicChange
{
    /// <summary>Set by the handler: only the stock tells whether shoppers see a difference.</summary>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

internal sealed class ChangeOrderStatusValidator : AbstractValidator<ChangeOrderStatus>
{
    public ChangeOrderStatusValidator()
    {
        RuleFor(command => command.Status).IsInEnum();
        RuleFor(command => command.CancelReason).IsInEnum();
        RuleFor(command => command.Note).MaximumLength(OrderHistoryEntry.MaxNoteLength);
        RuleFor(command => command.Version).RowVersion();
    }
}

internal sealed class ChangeOrderStatusHandler(
    IAppDbContext db, ICurrentAdmin admin, IOrderLocks orders, IVariantLock variants, OrderNotices notices, IClock clock)
    : ICommandHandler<ChangeOrderStatus, AdminOrderView>
{
    public async Task<Result<AdminOrderView>> HandleAsync(ChangeOrderStatus command, CancellationToken cancellationToken)
    {
        var held = await orders.HoldAsync(command.Id, command.Version, cancellationToken);
        if (held.IsFailure)
        {
            return held.Error;
        }

        var (order, now) = (held.Value, clock.UtcNow);
        var changed = order.ChangeStatus(command.Status, admin.AsActor(), now, command.CancelReason, command.Note);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        if (order.Status is OrderStatus.Cancelled)
        {
            command.ChangedTags = await StockChanges.PutBackAsync(
                db, variants, order, order.Items, StockReason.OrderCancel, admin.Id, cancellationToken);
        }

        await notices.AddAsync(order, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return await AdminOrderView.ReadAsync(db, order.Id, now, cancellationToken);
    }
}
