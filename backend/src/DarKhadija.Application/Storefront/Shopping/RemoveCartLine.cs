using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>Takes a line out of the bag, whether or not it can still be bought. One that is not there is fine.</summary>
public sealed record RemoveCartLine(int VariantId, Language Language) : ICommand<CartView>, IWithoutTransaction;

internal sealed class RemoveCartLineValidator : AbstractValidator<RemoveCartLine>
{
    public RemoveCartLineValidator() => RuleFor(command => command.VariantId).GreaterThan(0);
}

internal sealed class RemoveCartLineHandler(IAppDbContext db, ICartStore carts, IShopper shopper, IClock clock)
    : ICommandHandler<RemoveCartLine, CartView>
{
    public async Task<Result<CartView>> HandleAsync(RemoveCartLine command, CancellationToken cancellationToken)
    {
        if (shopper.Current is not { } guest)
        {
            return CartView.Empty;
        }

        await carts.RemoveAsync(guest, [command.VariantId], cancellationToken);
        shopper.Keep(guest);
        return await CartView.ReadAsync(db, carts, guest, command.Language, clock.UtcNow, cancellationToken);
    }
}
