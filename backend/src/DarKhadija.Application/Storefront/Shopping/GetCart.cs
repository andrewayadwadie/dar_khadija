using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>The bag, for the drawer and the bag page.</summary>
public sealed record GetCart(Language Language) : IQuery<CartView>;

internal sealed class GetCartHandler(IAppDbContext db, ICartStore carts, IShopper shopper, IClock clock)
    : IQueryHandler<GetCart, CartView>
{
    public async Task<Result<CartView>> HandleAsync(GetCart query, CancellationToken cancellationToken) =>
        shopper.Current is { } guest
            ? await CartView.ReadAsync(db, carts, guest, query.Language, clock.UtcNow, cancellationToken)
            : CartView.Empty;
}
