using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Storefront.Shopping;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.Promotions.Storefront;

/// <summary>
/// Puts a code in the bag when it gives something now (012, FR-008a). A refusal leaves the bag as it was, also an older
/// code. Without a transaction, because a repeated one would count a try twice.
/// </summary>
/// <param name="Code">As she typed it.</param>
public sealed record ApplyCoupon(string? Code, Language Language) : ICommand<CartView>, IWithoutTransaction;

internal sealed class ApplyCouponValidator : AbstractValidator<ApplyCoupon>
{
    public ApplyCouponValidator() => RuleFor(command => command.Code).NotEmpty();
}

internal sealed class ApplyCouponHandler(
    IAppDbContext db, ICartStore carts, IShopper shopper, ICurrentCustomer caller, ICouponTryLimits limits, IClock clock)
    : ICommandHandler<ApplyCoupon, CartView>
{
    public async Task<Result<CartView>> HandleAsync(ApplyCoupon command, CancellationToken cancellationToken)
    {
        // Before the code is looked at, so nobody tries codes without a bag.
        if (shopper.Current is not { } her || await carts.ReadAsync(her, cancellationToken) is not { Lines.Count: > 0 } stored)
        {
            return OrderErrors.CartEmpty;
        }

        var address = caller.Ip ?? "unknown";
        if (await limits.CountAsync(her, address, cancellationToken) is { } wait)
        {
            return CouponErrors.TooManyTries(wait);
        }

        var code = CouponCode.Clean(command.Code);
        if (!CouponCode.IsValid(code))
        {
            return CouponErrors.For(CouponProblem.Invalid);
        }

        var cart = await CartView.ShowAsync(
            db, stored with { CouponCode = code }, her, command.Language, clock.UtcNow, cancellationToken);
        var problem = cart.Coupon?.Problem;
        if (problem is not CouponProblem.Invalid)
        {
            await limits.GiveBackAsync(her, address, cancellationToken);
        }

        if (problem is { } reason)
        {
            return CouponErrors.For(reason, cart.Coupon?.Remaining);
        }

        await carts.SaveCouponAsync(her, code, cancellationToken);
        shopper.Keep(her);
        return cart;
    }
}
