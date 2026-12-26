using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reports;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reports;

/// <summary>What the shop sold in a period, with its chart (015, US1, FR-001 to FR-001c).</summary>
public sealed record GetOverviewSales(PeriodQuery Period) : IQuery<OverviewSales>;

/// <inheritdoc cref="CountFigure"/>
public sealed record AmountFigure(decimal Value, decimal Previous);

/// <summary>An average of a period, and of the period before it. Null where there was nothing to take it from.</summary>
public sealed record AverageFigure(decimal? Value, decimal? Previous);

/// <param name="IsComparedUntilNow">The period before ends at this time of day, because the period ends today.</param>
/// <param name="Delivered">Revenue on the day of the delivery.</param>
/// <param name="Expected">
/// Revenue of the orders that are confirmed and not delivered yet, on the day they were placed. It has nothing to be
/// compared with: what was expected before has mostly been delivered since.
/// </param>
/// <param name="AverageOrder">The delivered revenue of one delivered order. Null without any.</param>
/// <param name="NewCustomers">Accounts registered in the period, also those that were deleted since.</param>
public sealed record OverviewSales(
    DateRange Range, DateTime TakenAt, bool IsComparedUntilNow, AmountFigure Delivered, decimal Expected, CountFigure DeliveredOrders,
    AverageFigure AverageOrder, CountFigure NewCustomers, SalesChart Chart);

/// <summary>At least the last 14 days of the period, also when it is shorter. In days up to 62 of them, and in months above that.</summary>
public sealed record SalesChart(DayGroup Unit, IReadOnlyList<SalesPoint> Points);

/// <param name="From">The first and last month may be parts of one.</param>
public sealed record SalesPoint(DateOnly From, DateOnly To, decimal Delivered, decimal Expected);

internal sealed class GetOverviewSalesHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetOverviewSales, OverviewSales>
{
    public async Task<Result<OverviewSales>> HandleAsync(GetOverviewSales query, CancellationToken cancellationToken)
    {
        var read = query.Period.Read(clock);
        if (read.IsFailure)
        {
            return read.Error;
        }

        var period = read.Value;
        var takenAt = clock.UtcNow;
        var orders = db.Orders.AsNoTracking();

        // The chart has all days of the period, so its hours hold the figures as well.
        var chart = Moments.Of(period.ChartDays);
        var delivered = await HoursAsync(orders.Delivered().Within(chart), cancellationToken);
        var expected = await HoursAsync(orders.Expected().Within(chart), cancellationToken);
        var now = Total(period.Days, delivered);
        var before = await orders.Delivered().Within(Moments.Before(period)).GroupBy(_ => 1)
            .Select(all => new Sold(all.Count(), all.Sum(order => order.Revenue))).SingleOrDefaultAsync(cancellationToken) ?? Sold.Nothing;

        return new OverviewSales(
            DateRange.Of(period.Days), takenAt, period.IsComparedUntilNow,
            new AmountFigure(now.Revenue, before.Revenue), Total(period.Days, expected).Revenue,
            new CountFigure(now.Orders, before.Orders), new AverageFigure(now.Average, before.Average),
            new CountFigure(
                await CountCustomersAsync(Moments.Of(period.Days), cancellationToken),
                await CountCustomersAsync(Moments.Before(period), cancellationToken)),
            new SalesChart(period.ChartUnit, [.. CairoHours.Split(period.ChartDays, period.ChartUnit, delivered)
                .Zip(CairoHours.Split(period.ChartDays, period.ChartUnit, expected), (sold, open) => new SalesPoint(
                    sold.Days.First, sold.Days.Last, sold.Hours.Sum(hour => hour.Revenue), open.Hours.Sum(hour => hour.Revenue)))]));
    }

    private static Task<List<SoldHour>> HoursAsync(IQueryable<CountedOrder> orders, CancellationToken cancellationToken) => orders
        .GroupBy(order => new { order.At.Date, order.At.Hour })
        .Select(hour => new SoldHour(hour.Key.Date, hour.Key.Hour, hour.Count(), hour.Sum(order => order.Revenue)))
        .ToListAsync(cancellationToken);

    private static Sold Total(DaySpan days, IEnumerable<SoldHour> hours)
    {
        var within = hours.Where(hour => CairoHours.DayOf(hour) is var day && day >= days.First && day <= days.Last).ToList();
        return new Sold(within.Sum(hour => hour.Orders), within.Sum(hour => hour.Revenue));
    }

    private Task<int> CountCustomersAsync(Moments during, CancellationToken cancellationToken) =>
        db.Customers.CountAsync(customer => customer.CreatedAt >= during.Start && customer.CreatedAt < during.End, cancellationToken);

    private sealed record SoldHour(DateTime Date, int Hour, int Orders, decimal Revenue) : IUtcHour;

    private sealed record Sold(int Orders, decimal Revenue)
    {
        public static readonly Sold Nothing = new(0, 0);

        public decimal? Average => Orders == 0 ? null : decimal.Round(Revenue / Orders, 2, MidpointRounding.AwayFromZero);
    }
}
