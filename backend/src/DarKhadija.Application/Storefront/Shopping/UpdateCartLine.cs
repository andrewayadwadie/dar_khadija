using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>Sets a line's total, which ends the line's notices. A refusal leaves the line as it was.</summary>
/// <param name="UnitPrice">
/// The price the bag showed her, only compared. If it is another one by now, the line still says so afterwards.
/// </param>
public sealed record UpdateCartLine(int VariantId, int Quantity, decimal? UnitPrice, Language Language) : ICommand<CartView>, IWithoutTransaction;

internal sealed class UpdateCartLineValidator : AbstractValidator<UpdateCartLine>
{
    public UpdateCartLineValidator()
    {
        RuleFor(command => command.VariantId).GreaterThan(0);
        RuleFor(command => command.Quantity).GreaterThan(0);
    }
}

internal sealed class UpdateCartLineHandler(IAppDbContext db, ICartStore carts, IShopper shopper, IClock clock)
    : ICommandHandler<UpdateCartLine, CartView>
{
    private const int Attempts = 3;

    public async Task<Result<CartView>> HandleAsync(UpdateCartLine command, CancellationToken cancellationToken)
    {
        if (shopper.Current is not { } guest
            || await carts.FindAsync(guest, command.VariantId, cancellationToken) is not { } held)
        {
            return ShoppingErrors.LineNotFound;
        }

        var found = await db.VariantsShoppersSee()
            .SingleOrDefaultAsync(item => item.Variant.Id == command.VariantId, cancellationToken);
        if (found is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        var threshold = await db.SiteSettings.Select(settings => settings.LowStockThreshold).SingleAsync(cancellationToken);
        var check = CartLimits.CheckLine(found.Variant, threshold, command.Quantity);
        if (check.IsFailure)
        {
            return check.Error;
        }

        var price = found.Price.Amount;
        for (var attempt = 0; attempt < Attempts; attempt++)
        {
            var line = held with
            {
                Quantity = command.Quantity,
                PriceSeen = command.UnitPrice == price ? price : held.PriceSeen,
            };
            var save = await carts.SaveAsync(guest, line, held.Quantity, cancellationToken);
            if (save.Outcome == CartSaveOutcome.Saved)
            {
                shopper.Keep(guest);
                return await CartView.ReadAsync(db, carts, guest, command.Language, clock.UtcNow, cancellationToken);
            }

            // Another tab changed it first. The last one wins, unless that tab removed the line.
            if (await carts.FindAsync(guest, command.VariantId, cancellationToken) is not { } now)
            {
                return ShoppingErrors.LineNotFound;
            }

            held = now;
        }

        return ShoppingErrors.LineBusy;
    }
}
