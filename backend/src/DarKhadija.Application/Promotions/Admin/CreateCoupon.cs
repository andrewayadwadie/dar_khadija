using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Promotions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <summary>
/// Adds a coupon with one code (012, US1), or with a prefix and a number a batch of codes that work once each (US5).
/// Shoppers can use it from its start on.
/// </summary>
public sealed record CreateCoupon : CouponFields, ICommand<CouponView>
{
    /// <summary>Kept in capitals with Latin digits, and unique over all coupons, also archived ones. None for a batch.</summary>
    public string? Code { get; init; }

    /// <summary>What every code of a batch begins with, kept like <see cref="Code"/>.</summary>
    public string? CodePrefix { get; init; }

    /// <summary>1 to 1,000, and never changed afterwards. Only for a batch.</summary>
    public int? CodesCount { get; init; }

    internal bool IsBatch => CodePrefix is not null || CodesCount is not null;
}

internal sealed class CreateCouponValidator : CouponFieldsValidator<CreateCoupon>
{
    public CreateCouponValidator() => RuleFor(command => command.Code).Empty()
        .When(command => command.IsBatch).WithMessage("Either one code, or a prefix and how many.");
}

internal sealed class CreateCouponHandler(IAppDbContext db, IClock clock) : ICommandHandler<CreateCoupon, CouponView>
{
    public async Task<Result<CouponView>> HandleAsync(CreateCoupon command, CancellationToken cancellationToken)
    {
        var created = Create(command);
        if (created.IsFailure)
        {
            return created.Error;
        }

        var chosen = await CouponChoices.Of(created.Value).CheckAsync(db, CouponChoices.None, cancellationToken);
        if (chosen.IsFailure)
        {
            return chosen.Error;
        }

        // The unique index has the last word when two admins save the same code at once, with the same answer.
        while (await IsTakenAsync(created.Value, cancellationToken))
        {
            if (!command.IsBatch)
            {
                return CouponErrors.CodeTaken;
            }

            created = Create(command); // One of the drawn codes exists, which hardly ever happens. It draws all of them again.
        }

        db.Coupons.Add(created.Value);
        await db.SaveChangesAsync(cancellationToken);
        return await CouponViews.ReadAsync(db, created.Value.Id, clock.UtcNow, cancellationToken);
    }

    private Result<Coupon> Create(CreateCoupon command) => command.IsBatch
        ? Coupon.CreateBatch(command.ToTerms(), command.CodePrefix, command.CodesCount ?? 0, clock.UtcNow)
        : Coupon.Create(command.ToTerms(), command.Code, clock.UtcNow);

    private Task<bool> IsTakenAsync(Coupon coupon, CancellationToken cancellationToken)
    {
        var codes = coupon.Codes.Select(code => code.Code).ToList();
        return db.CouponCodes.AnyAsync(known => codes.Contains(known.Code), cancellationToken);
    }
}
