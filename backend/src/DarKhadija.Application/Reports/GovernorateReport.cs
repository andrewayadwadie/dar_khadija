using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reports;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reports;

/// <summary>What was delivered to each governorate (015, US3, FR-004).</summary>
public sealed record GetGovernorateReport(PeriodQuery Period) : IQuery<GovernorateReport>;

/// <param name="Rows">Those that brought most first, and none without a delivery.</param>
public sealed record GovernorateReport(DateRange Range, IReadOnlyList<GovernorateSales> Rows, GovernorateTotal Total);

public sealed record GovernorateSales(int Id, string NameAr, string NameEn, int Orders, decimal Revenue, decimal DeliveryFees);

/// <param name="DeliveryFees">What the customers paid, not what the couriers cost.</param>
public sealed record GovernorateTotal(int Orders, decimal Revenue, decimal DeliveryFees);

internal sealed class GetGovernorateReportHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetGovernorateReport, GovernorateReport>
{
    public async Task<Result<GovernorateReport>> HandleAsync(GetGovernorateReport query, CancellationToken cancellationToken)
    {
        var read = query.Period.Read(clock);
        return read.IsFailure ? read.Error : await ReadAsync(db, read.Value.Days, cancellationToken);
    }

    internal static async Task<GovernorateReport> ReadAsync(IAppDbContext db, DaySpan days, CancellationToken cancellationToken)
    {
        var rows = await (
            from sold in db.Orders.AsNoTracking().Delivered().Within(Moments.Of(days)).GroupBy(order => order.GovernorateId)
                .Select(orders => new
                {
                    Id = orders.Key,
                    Orders = orders.Count(),
                    Revenue = orders.Sum(order => order.Revenue),
                    Fees = orders.Sum(order => order.ShippingFee),
                })
            join governorate in db.Governorates on sold.Id equals governorate.Id
            orderby sold.Revenue descending, sold.Orders descending, sold.Id
            select new GovernorateSales(sold.Id, governorate.Name.Ar, governorate.Name.En, sold.Orders, sold.Revenue, sold.Fees))
            .ToListAsync(cancellationToken);
        return new GovernorateReport(DateRange.Of(days), rows, new GovernorateTotal(
            rows.Sum(row => row.Orders), rows.Sum(row => row.Revenue), rows.Sum(row => row.DeliveryFees)));
    }
}
