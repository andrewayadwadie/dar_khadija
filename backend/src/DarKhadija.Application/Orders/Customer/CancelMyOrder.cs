using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Customer;

/// <summary>The body of POST /me/orders/{number}/cancel.</summary>
/// <param name="Reason">ChangedMind, WrongItems, WrongAddress, TakesTooLong or CustomerOther.</param>
public sealed record CancelMyOrderBody(CancelReason Reason)
{
    public CancelMyOrder ToCommand(string number, Language language) => new(number, Reason, language);
}

/// <summary>Cancels her order while nobody at the shop has confirmed it, and puts its pieces back (011, FR-007, FR-008).</summary>
public sealed record CancelMyOrder(string Number, CancelReason Reason, Language Language) : ICommand<MyOrderView>, IPublicChange
{
    /// <summary>Set by the handler: only the stock tells whether shoppers see a difference.</summary>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

internal sealed class CancelMyOrderHandler(
    IAppDbContext db, ICurrentCustomer caller, IOrderLocks orders, IVariantLock variants, OrderNotices notices, IClock clock)
    : ICommandHandler<CancelMyOrder, MyOrderView>
{
    public async Task<Result<MyOrderView>> HandleAsync(CancelMyOrder command, CancellationToken cancellationToken)
    {
        if (caller.Id is not { } id)
        {
            return CustomerErrors.SessionEnded;
        }

        var orderId = await db.Orders.Where(found => found.CustomerId == id && found.Number == command.Number)
            .Select(found => (int?)found.Id).SingleOrDefaultAsync(cancellationToken);

        // The staff may be confirming it at this moment. Whoever comes second is refused.
        if (orderId is not { } known || await orders.LockAsync(known, cancellationToken) is not { } order)
        {
            return OrderErrors.NotFound;
        }

        var cancelled = order.ChangeStatus(OrderStatus.Cancelled, OrderActor.Customer, clock.UtcNow, command.Reason);
        if (cancelled.IsFailure)
        {
            return cancelled.Error;
        }

        command.ChangedTags = await StockChanges.PutBackAsync(
            db, variants, order, order.Items, StockReason.OrderCancel, adminUserId: null, cancellationToken);
        await notices.AddAsync(order, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await db.OrderHistory.Where(entry => entry.OrderId == known).LoadAsync(cancellationToken); // The answer has every step.
        return MyOrderView.Of(order, command.Language, toRate: []);
    }
}
