using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Checkout;

/// <summary>What the Owner's settings say about an order, with her open orders. The page and the order itself use the same.</summary>
internal sealed record CheckoutRules(
    int LowStockThreshold, Money? FreeShippingThreshold, Money? MaxOrderTotal, int MaxOpenOrders, int OpenOrders)
{
    public static Task<CheckoutRules> ReadAsync(IAppDbContext db, int customerId, CancellationToken cancellationToken) =>
        db.SiteSettings.Select(settings => new CheckoutRules(
            settings.LowStockThreshold, settings.FreeShippingThreshold, settings.MaxOrderTotal, settings.MaxOpenOrders,
            db.Orders.Count(order => order.CustomerId == customerId && OrderPolicy.OpenStatuses.Contains(order.Status))))
            .SingleAsync(cancellationToken);

    public Result CheckOpenOrders() => OrderPolicy.CheckOpenOrders(OpenOrders, MaxOpenOrders);
}
