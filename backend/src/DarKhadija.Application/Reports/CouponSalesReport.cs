using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders;
using DarKhadija.Application.Promotions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reports;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reports;

/// <summary>
/// What was delivered with each coupon, and without one (015, US3, FR-004). The report of one coupon (012) counts more:
/// also the orders that are still on their way, on the day they were placed.
/// </summary>
public sealed record GetCouponSalesReport(PeriodQuery Period) : IQuery<CouponSalesReport>;

/// <param name="Rows">The coupons that brought most first, and the orders without one last.</param>
public sealed record CouponSalesReport(DateRange Range, IReadOnlyList<CouponSales> Rows, CouponSalesTotal Total);

/// <param name="Id">Null for the orders without a coupon.</param>
/// <param name="Code">Of a batch what all of its codes begin with. Null for the orders without a coupon.</param>
/// <inheritdoc cref="CouponSalesTotal"/>
public sealed record CouponSales(int? Id, string? Code, int Orders, decimal Discount, decimal WaivedDelivery, decimal Revenue);

/// <param name="Discount">Of the pieces that were kept.</param>
/// <param name="WaivedDelivery">The delivery that the shop paid for.</param>
public sealed record CouponSalesTotal(int Orders, decimal Discount, decimal WaivedDelivery, decimal Revenue);

internal sealed class GetCouponSalesReportHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetCouponSalesReport, CouponSalesReport>
{
    public async Task<Result<CouponSalesReport>> HandleAsync(GetCouponSalesReport query, CancellationToken cancellationToken)
    {
        var read = query.Period.Read(clock);
        return read.IsFailure ? read.Error : await ReadAsync(db, read.Value.Days, cancellationToken);
    }

    internal static async Task<CouponSalesReport> ReadAsync(IAppDbContext db, DaySpan days, CancellationToken cancellationToken)
    {
        var during = Moments.Of(days);
        var coupons = await CouponUses.DeliveredAsync(db, during, most: null, cancellationToken);
        List<CouponSales> rows =
        [
            .. coupons.Select(coupon => new CouponSales(
                coupon.Id, coupon.Code, coupon.Orders, coupon.Figures.LineDiscount, coupon.Figures.ShippingDiscount, coupon.Figures.Revenue)),
        ];

        // Nothing but a coupon takes something off an order.
        var without = await db.Orders.AsNoTracking().Delivered().Within(during).Where(order => order.CouponId == null).GroupBy(_ => 1)
            .Select(orders => new { Orders = orders.Count(), Revenue = orders.Sum(order => order.Revenue) })
            .SingleOrDefaultAsync(cancellationToken);
        if (without is not null)
        {
            rows.Add(new CouponSales(null, null, without.Orders, 0, 0, without.Revenue));
        }

        return new CouponSalesReport(DateRange.Of(days), rows, new CouponSalesTotal(
            rows.Sum(row => row.Orders), rows.Sum(row => row.Discount), rows.Sum(row => row.WaivedDelivery), rows.Sum(row => row.Revenue)));
    }
}
