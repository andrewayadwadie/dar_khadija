using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Settings;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>
/// What the order would cost if it went to this governorate, to show before saving a correction (011, FR-009a). Its own
/// governorate keeps the fee it has.
/// </summary>
public sealed record QuoteDelivery(int Id, int GovernorateId) : IQuery<DeliveryQuote>;

internal sealed class QuoteDeliveryHandler(IAppDbContext db) : IQueryHandler<QuoteDelivery, DeliveryQuote>
{
    public async Task<Result<DeliveryQuote>> HandleAsync(QuoteDelivery query, CancellationToken cancellationToken)
    {
        var order = await db.Orders.AsNoTracking().SingleOrDefaultAsync(found => found.Id == query.Id, cancellationToken);
        if (order is null)
        {
            return OrderErrors.NotFound;
        }

        var governorate = await db.Governorates.AsNoTracking()
            .SingleOrDefaultAsync(found => found.Id == query.GovernorateId, cancellationToken);
        if (governorate is null)
        {
            return SettingsErrors.GovernorateNotServed;
        }

        var threshold = await db.SiteSettings.Select(settings => settings.FreeShippingThreshold).SingleAsync(cancellationToken);
        return order.QuoteDelivery(governorate, threshold);
    }
}
