using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Shopping;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>Saves a product to the favourites. Saving it again changes nothing.</summary>
public sealed record SaveFavorite(int ProductId) : ICommand<Unit>, IWithoutTransaction;

internal sealed class SaveFavoriteValidator : AbstractValidator<SaveFavorite>
{
    public SaveFavoriteValidator() => RuleFor(command => command.ProductId).GreaterThan(0);
}

internal sealed class SaveFavoriteHandler(IAppDbContext db, IFavoritesStore favorites, IShopper shopper, IClock clock)
    : ICommandHandler<SaveFavorite, Unit>
{
    public async Task<Result<Unit>> HandleAsync(SaveFavorite command, CancellationToken cancellationToken)
    {
        if (!await db.Products.VisibleToShoppers(db.Categories)
            .AnyAsync(product => product.Id == command.ProductId, cancellationToken))
        {
            return CatalogErrors.ProductNotFound;
        }

        var guest = shopper.Current ?? ShopperId.NewGuest();
        if (!await favorites.SaveAsync(guest, [command.ProductId], clock.UtcNow, cancellationToken))
        {
            return ShoppingErrors.FavoritesFull;
        }

        shopper.Keep(guest);
        return new Unit();
    }
}
