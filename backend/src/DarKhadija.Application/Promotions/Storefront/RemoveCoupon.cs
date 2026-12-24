using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Shopping;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Promotions.Storefront;

/// <summary>Takes the code out of the bag, whether or not it gave anything. Without one it is fine too.</summary>
public sealed record RemoveCoupon(Language Language) : ICommand<CartView>, IWithoutTransaction;

internal sealed class RemoveCouponHandler(IAppDbContext db, ICartStore carts, IShopper shopper, IClock clock)
    : ICommandHandler<RemoveCoupon, CartView>
{
    public async Task<Result<CartView>> HandleAsync(RemoveCoupon command, CancellationToken cancellationToken)
    {
        if (shopper.Current is not { } her)
        {
            return CartView.Empty;
        }

        await carts.SaveCouponAsync(her, code: null, cancellationToken);
        shopper.Keep(her);
        return await CartView.ReadAsync(db, carts, her, command.Language, clock.UtcNow, cancellationToken);
    }
}
