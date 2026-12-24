using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>What the hearts and the header counts need. Asking keeps her lists for another 30 days.</summary>
public sealed record GetShopperState : IQuery<ShopperState>;

/// <summary>Both lists newest first.</summary>
/// <param name="Favorites">Product ids, without the products that are hidden now.</param>
/// <param name="Cart">The lines as she left them; the bag itself checks prices and stock.</param>
/// <param name="IsCustomer">She is signed in, so the lists are her account's.</param>
public sealed record ShopperState(IReadOnlyList<int> Favorites, IReadOnlyList<ShopperLine> Cart, bool IsCustomer)
{
    public static readonly ShopperState Empty = new([], [], IsCustomer: false);

    internal static async Task<ShopperState> ReadAsync(
        IAppDbContext db, ICartStore carts, IFavoritesStore favorites, ShopperId shopper, CancellationToken cancellationToken)
    {
        var cart = await carts.ReadAsync(shopper, cancellationToken);
        var saved = await favorites.ReadAsync(shopper, cancellationToken);
        var visible = saved.Count == 0
            ? []
            : await db.Products.VisibleToShoppers(db.Categories)
                .Where(product => saved.Contains(product.Id))
                .Select(product => product.Id)
                .ToHashSetAsync(cancellationToken);
        return new ShopperState(
            [.. saved.Where(visible.Contains)],
            [.. cart.Lines.Select(line => new ShopperLine(line.VariantId, line.Quantity))],
            IsCustomer: shopper.CustomerId is not null);
    }
}

public sealed record ShopperLine(int VariantId, int Quantity);

internal sealed class GetShopperStateHandler(
    IAppDbContext db, ICartStore carts, IFavoritesStore favorites, IShopper shopper) : IQueryHandler<GetShopperState, ShopperState>
{
    public async Task<Result<ShopperState>> HandleAsync(GetShopperState query, CancellationToken cancellationToken)
    {
        if (shopper.Current is not { } guest)
        {
            return ShopperState.Empty;
        }

        await carts.KeepAsync(guest, cancellationToken);
        await favorites.KeepAsync(guest, cancellationToken);
        shopper.Keep(guest);
        return await ShopperState.ReadAsync(db, carts, favorites, guest, cancellationToken);
    }
}
