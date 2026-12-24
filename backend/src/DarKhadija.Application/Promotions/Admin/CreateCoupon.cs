using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <summary>Adds a coupon with one code (012, US1). Shoppers can use it from its start on.</summary>
public sealed record CreateCoupon : CouponFields, ICommand<CouponView>
{
    /// <summary>Kept in capitals with Latin digits, and unique over all coupons, also archived ones.</summary>
    public required string? Code { get; init; }
}

internal sealed class CreateCouponValidator : CouponFieldsValidator<CreateCoupon>;

internal sealed class CreateCouponHandler(IAppDbContext db, IClock clock) : ICommandHandler<CreateCoupon, CouponView>
{
    public async Task<Result<CouponView>> HandleAsync(CreateCoupon command, CancellationToken cancellationToken)
    {
        var created = Coupon.Create(command.ToTerms(), command.Code, clock.UtcNow);
        if (created.IsFailure)
        {
            return created.Error;
        }

        var coupon = created.Value;
        var chosen = await CouponChoices.CheckAsync(db, coupon, cancellationToken);
        if (chosen.IsFailure)
        {
            return chosen.Error;
        }

        // The unique index has the last word when two admins save the same code at once, with the same answer.
        if (await db.CouponCodes.AnyAsync(known => known.Code == coupon.Code, cancellationToken))
        {
            return CouponErrors.CodeTaken;
        }

        db.Coupons.Add(coupon);
        await db.SaveChangesAsync(cancellationToken);
        return await CouponViews.ReadAsync(db, coupon.Id, clock.UtcNow, cancellationToken);
    }
}
