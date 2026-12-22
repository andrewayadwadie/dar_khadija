using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using FluentValidation;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>Removes a product, hidden or not, from the favourites. One that is not there is fine.</summary>
public sealed record RemoveFavorite(int ProductId) : ICommand<Unit>, IWithoutTransaction;

internal sealed class RemoveFavoriteValidator : AbstractValidator<RemoveFavorite>
{
    public RemoveFavoriteValidator() => RuleFor(command => command.ProductId).GreaterThan(0);
}

internal sealed class RemoveFavoriteHandler(IFavoritesStore favorites, IShopper shopper) : ICommandHandler<RemoveFavorite, Unit>
{
    public async Task<Result<Unit>> HandleAsync(RemoveFavorite command, CancellationToken cancellationToken)
    {
        if (shopper.Current is { } guest)
        {
            await favorites.RemoveAsync(guest, command.ProductId, cancellationToken);
            shopper.Keep(guest);
        }

        return new Unit();
    }
}
