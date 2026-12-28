using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.BackInStock;

/// <summary>What she waits for of one product, by her number: that of her account, or one she confirmed as a guest today.</summary>
public sealed record GetAlerts(int ProductId) : IQuery<AlertsView>;

/// <param name="VariantIds">What she will be told about.</param>
/// <param name="HasProvenPhone">Whether one tap is enough. Otherwise she confirms a number first.</param>
public sealed record AlertsView(IReadOnlyList<int> VariantIds, bool HasProvenPhone);

internal sealed class GetAlertsValidator : AbstractValidator<GetAlerts>
{
    public GetAlertsValidator() => RuleFor(query => query.ProductId).GreaterThan(0);
}

internal sealed class GetAlertsHandler(IAppDbContext db, AlertDesk desk) : IQueryHandler<GetAlerts, AlertsView>
{
    public async Task<Result<AlertsView>> HandleAsync(GetAlerts query, CancellationToken cancellationToken)
    {
        if (await desk.FindPhoneAsync(cancellationToken) is not { } phone)
        {
            return new AlertsView([], HasProvenPhone: false);
        }

        var variants = await db.BackInStockAlerts.WaitingFor(phone)
            .Where(alert => db.ProductVariants.Any(variant => variant.Id == alert.VariantId && variant.ProductId == query.ProductId))
            .OrderBy(alert => alert.VariantId).Select(alert => alert.VariantId)
            .ToListAsync(cancellationToken);
        return new AlertsView(variants, HasProvenPhone: true);
    }
}
