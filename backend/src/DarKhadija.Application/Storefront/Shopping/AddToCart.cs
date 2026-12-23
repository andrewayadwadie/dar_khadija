using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Shopping;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>Puts this many more pieces of a variant in the bag, if its line's new total can be filled.</summary>
/// <param name="AtLeast">
/// "Buy now" (011): the line gets at least <paramref name="Quantity"/> pieces instead of that many more, so going back
/// and tapping again does not buy two.
/// </param>
public sealed record AddToCart(int VariantId, int Quantity, bool AtLeast = false) : ICommand<AddedToCart>, IWithoutTransaction;

/// <param name="Quantity">The line's new total.</param>
/// <param name="ItemsCount">The pieces of every line in the bag.</param>
public sealed record AddedToCart(int VariantId, int Quantity, int ItemsCount);

internal sealed class AddToCartValidator : AbstractValidator<AddToCart>
{
    public AddToCartValidator()
    {
        RuleFor(command => command.VariantId).GreaterThan(0);
        RuleFor(command => command.Quantity).GreaterThan(0);
    }
}

internal sealed class AddToCartHandler(IAppDbContext db, ICartStore carts, IShopper shopper, IClock clock)
    : ICommandHandler<AddToCart, AddedToCart>
{
    private const int Attempts = 3;

    public async Task<Result<AddedToCart>> HandleAsync(AddToCart command, CancellationToken cancellationToken)
    {
        var found = await db.VariantsShoppersSee()
            .SingleOrDefaultAsync(item => item.Variant.Id == command.VariantId, cancellationToken);
        if (found is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        var threshold = await db.SiteSettings.Select(settings => settings.LowStockThreshold).SingleAsync(cancellationToken);
        var guest = shopper.Current ?? ShopperId.NewGuest();

        // Every quantity over the limit is refused alike, so a huge one never overflows the sum.
        var asked = Math.Min(command.Quantity, BagLineQuantity.MaxPerLine + 1);
        for (var attempt = 0; attempt < Attempts; attempt++)
        {
            var held = await carts.FindAsync(guest, command.VariantId, cancellationToken);
            var before = held?.Quantity ?? 0;
            var wanted = command.AtLeast ? asked : before + asked;
            var check = CartLimits.CheckLine(found.Variant, threshold, wanted);
            if (check.IsFailure)
            {
                return check.Error;
            }

            // An older line keeps the price she saw: a card says nothing about what changed in the bag.
            var line = held is null
                ? new CartLine(command.VariantId, wanted, found.Price.Amount, clock.UtcNow)
                : held with { Quantity = Math.Max(before, wanted) };
            var save = await carts.SaveAsync(guest, line, before, cancellationToken);
            switch (save.Outcome)
            {
                case CartSaveOutcome.Saved:
                    shopper.Keep(guest);
                    return new AddedToCart(line.VariantId, line.Quantity, save.ItemsCount);
                case CartSaveOutcome.Full:
                    return ShoppingErrors.CartFull;
            }
        }

        return ShoppingErrors.LineBusy;
    }
}
