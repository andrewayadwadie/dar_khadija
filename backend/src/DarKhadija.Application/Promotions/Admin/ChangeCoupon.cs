using System.Text.Json.Serialization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Promotions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <summary>Replaces everything about a coupon (012, US4). Orders that have it keep what they were placed with.</summary>
public sealed record UpdateCoupon : CouponFields, ICommand<CouponView>
{
    [JsonIgnore]
    public int Id { get; init; }

    /// <summary>None for a batch, whose codes stay as they are.</summary>
    public string? Code { get; init; }

    /// <summary>As <see cref="CouponView.Version"/> gave it.</summary>
    public required string Version { get; init; }
}

/// <summary>Stops a coupon at once, or lets it work again.</summary>
public sealed record SetCouponActive(int Id, bool IsActive, string Version) : ICommand<CouponView>;

public sealed record SetCouponActiveBody(bool IsActive, string Version)
{
    public SetCouponActive ToCommand(int id) => new(id, IsActive, Version);
}

public enum CouponRemoval
{
    /// <summary>No order ever had it. Its code is free again.</summary>
    Deleted,

    /// <summary>Orders have it, also cancelled ones, so it stays for them and the reports. Nobody can use it again.</summary>
    Archived,
}

/// <summary>Which of the two is decided here and now, not when the admin was asked.</summary>
public sealed record DeleteCoupon(int Id) : ICommand<DeletedCoupon>;

public sealed record DeletedCoupon(CouponRemoval Result);

internal sealed class UpdateCouponValidator : CouponFieldsValidator<UpdateCoupon>
{
    public UpdateCouponValidator() => RuleFor(command => command.Version).RowVersion();
}

internal sealed class SetCouponActiveValidator : AbstractValidator<SetCouponActive>
{
    public SetCouponActiveValidator() => RuleFor(command => command.Version).RowVersion();
}

/// <summary>How every change of a coupon begins.</summary>
internal static class CouponDesk
{
    /// <summary>
    /// The coupon, held until the transaction ends, so that no order takes it between counting its uses and saving.
    /// Refused when a colleague changed it after this admin read it.
    /// </summary>
    public static async Task<Result<Coupon>> HoldAsync(
        this ICouponLocks coupons, int id, string version, CancellationToken cancellationToken)
    {
        if (await coupons.LockAsync(id, cancellationToken) is not { } coupon)
        {
            return CouponErrors.NotFound;
        }

        var current = coupon.CheckVersion(Convert.FromHexString(version));
        return current.IsFailure ? current.Error : coupon;
    }
}

internal sealed class UpdateCouponHandler(IAppDbContext db, ICouponLocks locks, IClock clock) : ICommandHandler<UpdateCoupon, CouponView>
{
    public async Task<Result<CouponView>> HandleAsync(UpdateCoupon command, CancellationToken cancellationToken)
    {
        var held = await locks.HoldAsync(command.Id, command.Version, cancellationToken);
        if (held.IsFailure)
        {
            return held.Error;
        }

        // What Change needs of it. A batch may have a thousand codes, and none of them changes.
        var coupon = held.Value;
        await db.CouponCustomers.Where(row => row.CouponId == coupon.Id).LoadAsync(cancellationToken);
        if (!coupon.IsBatch)
        {
            await db.CouponCodes.Where(row => row.CouponId == coupon.Id).LoadAsync(cancellationToken);
        }

        var before = CouponChoices.Of(coupon);
        var changed = coupon.Change(
            command.ToTerms(), command.Code, await CouponUses.UseOfAsync(db, coupon.Id, cancellationToken), clock.UtcNow);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        var chosen = await CouponChoices.Of(coupon).CheckAsync(db, before, cancellationToken);
        if (chosen.IsFailure)
        {
            return chosen.Error;
        }

        if (await db.CouponCodes.AnyAsync(known => known.Code == coupon.Code && known.CouponId != coupon.Id, cancellationToken))
        {
            return CouponErrors.CodeTaken;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await CouponViews.ReadAsync(db, coupon.Id, clock.UtcNow, cancellationToken);
    }
}

internal sealed class SetCouponActiveHandler(IAppDbContext db, ICouponLocks locks, IClock clock)
    : ICommandHandler<SetCouponActive, CouponView>
{
    public async Task<Result<CouponView>> HandleAsync(SetCouponActive command, CancellationToken cancellationToken)
    {
        var held = await locks.HoldAsync(command.Id, command.Version, cancellationToken);
        if (held.IsFailure)
        {
            return held.Error;
        }

        var changed = held.Value.SetActive(command.IsActive);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await CouponViews.ReadAsync(db, command.Id, clock.UtcNow, cancellationToken);
    }
}

internal sealed class DeleteCouponHandler(IAppDbContext db, ICouponLocks locks, IClock clock)
    : ICommandHandler<DeleteCoupon, DeletedCoupon>
{
    public async Task<Result<DeletedCoupon>> HandleAsync(DeleteCoupon command, CancellationToken cancellationToken)
    {
        if (await locks.LockAsync(command.Id, cancellationToken) is not { } coupon)
        {
            return CouponErrors.NotFound;
        }

        var isUsed = (await CouponUses.UseOfAsync(db, coupon.Id, cancellationToken)).HasOrders;
        if (isUsed)
        {
            var archived = coupon.Archive(clock.UtcNow);
            if (archived.IsFailure)
            {
                return archived.Error;
            }
        }
        else
        {
            db.Coupons.Remove(coupon); // Its codes and customers go with it.
        }

        await db.SaveChangesAsync(cancellationToken);
        return new DeletedCoupon(isUsed ? CouponRemoval.Archived : CouponRemoval.Deleted);
    }
}
