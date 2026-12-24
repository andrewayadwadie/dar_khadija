using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <param name="Date">A day in Cairo.</param>
public sealed record CouponDay(DateOnly Date, int Uses);

/// <summary>What a coupon did since it exists (012, US4, FR-006). Cancelled orders and lines that came back are not in the amounts.</summary>
/// <param name="Uses">Orders that were not cancelled.</param>
/// <param name="Customers">Different customers among them.</param>
/// <param name="DiscountTotal">Everything it took off, <paramref name="ShippingDiscountTotal"/> included.</param>
/// <param name="ShippingDiscountTotal">Only the delivery that the shop paid for.</param>
/// <param name="Revenue">What the lines she kept cost after the discount, without delivery.</param>
/// <param name="AverageOrder">The revenue of one order that did not come back whole. Null without any.</param>
/// <param name="ReturnedOrders">Orders that came back whole. They are uses too.</param>
/// <param name="UsesPerDay">Every day of the period that was asked for, also those without a use.</param>
public sealed record CouponReport(
    int Uses, int Customers, decimal DiscountTotal, decimal ShippingDiscountTotal, decimal Revenue, decimal? AverageOrder,
    int CancelledOrders, int ReturnedOrders, IReadOnlyList<CouponDay> UsesPerDay);

/// <summary>The period is only that of the days.</summary>
/// <param name="From">A day in Cairo. Both days or neither: then it is the last 30, of the coupon's own when it is over.</param>
/// <param name="To">A day in Cairo, included.</param>
public sealed record GetCouponReport(int Id, DateOnly? From = null, DateOnly? To = null) : IQuery<CouponReport>
{
    public const int DefaultDays = 30;

    public const int MaxDays = 92;
}

internal sealed class GetCouponReportValidator : AbstractValidator<GetCouponReport>
{
    /// <summary>Far enough from the ends of the calendar to be moved to another time zone.</summary>
    private static readonly DateOnly FirstDay = new(2000, 1, 1);

    private static readonly DateOnly LastDay = new(9000, 1, 1);

    public GetCouponReportValidator()
    {
        RuleFor(query => query.From).InclusiveBetween(FirstDay, LastDay);
        RuleFor(query => query.To).InclusiveBetween(FirstDay, LastDay);
        RuleFor(query => query.To)
            .Must((query, to) => (query.From, to) switch
            {
                (null, null) => true,
                ({ } first, { } last) => last.DayNumber - first.DayNumber is >= 0 and < GetCouponReport.MaxDays,
                _ => false,
            })
            .WithMessage($"Both days or neither, at most {GetCouponReport.MaxDays} days apart.");
    }
}

internal sealed class GetCouponReportHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetCouponReport, CouponReport>
{
    public async Task<Result<CouponReport>> HandleAsync(GetCouponReport query, CancellationToken cancellationToken)
    {
        var coupon = await db.Coupons.AsNoTracking().Where(found => found.Id == query.Id)
            .Select(found => new { found.EndsAt }).SingleOrDefaultAsync(cancellationToken);
        if (coupon is null)
        {
            return CouponErrors.NotFound;
        }

        var orders = await db.Orders.AsNoTracking().Where(order => order.CouponId == query.Id)
            .GroupBy(order => order.Status)
            .Select(status => new { status.Key, Count = status.Count() })
            .ToDictionaryAsync(status => status.Key, status => status.Count, cancellationToken);
        var cancelled = orders.GetValueOrDefault(OrderStatus.Cancelled);
        var returned = orders.GetValueOrDefault(OrderStatus.Returned);
        var uses = orders.Values.Sum() - cancelled;
        var customers = await db.Orders.UsesOf(query.Id).Select(order => order.CustomerId).Distinct().CountAsync(cancellationToken);
        var figures = (await CouponUses.FiguresAsync(db, [query.Id], cancellationToken)).GetValueOrDefault(query.Id, CouponFigures.None);
        return new CouponReport(
            uses, customers, figures.DiscountTotal, figures.ShippingDiscount, figures.Revenue,
            uses > returned ? decimal.Round(figures.Revenue / (uses - returned), 2, MidpointRounding.AwayFromZero) : null,
            cancelled, returned, await DaysAsync(query, coupon.EndsAt, cancellationToken));
    }

    private async Task<IReadOnlyList<CouponDay>> DaysAsync(GetCouponReport query, DateTime? endsAt, CancellationToken cancellationToken)
    {
        // An end at midnight is the end of the day before.
        var last = query.To ?? CairoTime.DateAt(endsAt < clock.UtcNow ? endsAt.Value.AddTicks(-1) : clock.UtcNow);
        var first = query.From ?? last.AddDays(1 - GetCouponReport.DefaultDays);
        var (start, end) = (CairoTime.StartOf(first), CairoTime.StartOf(last.AddDays(1)));
        var placed = await db.Orders.UsesOf(query.Id).Where(order => order.PlacedAt >= start && order.PlacedAt < end)
            .Select(order => order.PlacedAt).ToListAsync(cancellationToken);
        var perDay = placed.CountBy(CairoTime.DateAt).ToDictionary();
        return [.. Enumerable.Range(0, last.DayNumber - first.DayNumber + 1)
            .Select(first.AddDays).Select(day => new CouponDay(day, perDay.GetValueOrDefault(day)))];
    }
}
