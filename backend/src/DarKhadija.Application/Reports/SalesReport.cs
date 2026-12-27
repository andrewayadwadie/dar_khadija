using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reports;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reports;

/// <summary>What was ordered, delivered and paid by day, week or month (015, US3, FR-004).</summary>
public sealed record GetSalesReport(PeriodQuery Period, DayGroup GroupBy = DayGroup.Day) : IQuery<SalesReport>;

/// <param name="Rows">All days of the period in order, also those on which nothing happened.</param>
public sealed record SalesReport(DateRange Range, IReadOnlyList<SalesRow> Rows, SalesTotal Total);

/// <param name="From">The first and the last week or month may be parts of one.</param>
/// <inheritdoc cref="SalesTotal"/>
public sealed record SalesRow(
    DateOnly From, DateOnly To, int Placed, int Delivered, decimal Revenue, decimal Discount, decimal DeliveryFees, decimal Collected);

/// <param name="Placed">On these days, whatever became of them. All other figures count on the day of the delivery.</param>
/// <param name="Discount">Of the pieces that were kept.</param>
/// <param name="Collected">The cash: revenue and delivery fees together.</param>
public sealed record SalesTotal(int Placed, int Delivered, decimal Revenue, decimal Discount, decimal DeliveryFees, decimal Collected);

internal sealed class GetSalesReportValidator : AbstractValidator<GetSalesReport>
{
    public GetSalesReportValidator() => RuleFor(query => query.GroupBy).IsInEnum();
}

internal sealed class GetSalesReportHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetSalesReport, SalesReport>
{
    public async Task<Result<SalesReport>> HandleAsync(GetSalesReport query, CancellationToken cancellationToken)
    {
        var read = query.Period.Read(clock);
        return read.IsFailure ? read.Error : await ReadAsync(db, read.Value.Days, query.GroupBy, cancellationToken);
    }

    internal static async Task<SalesReport> ReadAsync(IAppDbContext db, DaySpan days, DayGroup groupBy, CancellationToken cancellationToken)
    {
        var during = Moments.Of(days);
        var delivered = db.Orders.AsNoTracking().Delivered().Within(during);
        var placed = await db.Orders.Where(order => order.PlacedAt >= during.Start && order.PlacedAt < during.End)
            .GroupBy(order => new { order.PlacedAt.Date, order.PlacedAt.Hour })
            .Select(hour => new SalesHour(hour.Key.Date, hour.Key.Hour) { Placed = hour.Count() })
            .ToListAsync(cancellationToken);
        var sold = await delivered.GroupBy(order => new { order.At.Date, order.At.Hour })
            .Select(hour => new SalesHour(hour.Key.Date, hour.Key.Hour)
            {
                Delivered = hour.Count(),
                Revenue = hour.Sum(order => order.Revenue),
                DeliveryFees = hour.Sum(order => order.ShippingFee),
            })
            .ToListAsync(cancellationToken);
        var discounts = await delivered.KeptLines(db).GroupBy(line => new { line.At.Date, line.At.Hour })
            .Select(hour => new SalesHour(hour.Key.Date, hour.Key.Hour) { Discount = hour.Sum(line => line.Discount) })
            .ToListAsync(cancellationToken);

        var parts = CairoHours.Split(days, groupBy, [.. placed, .. sold, .. discounts]);
        return new SalesReport(
            DateRange.Of(days),
            [
                .. parts.Select(part => (part.Days, Sum: Add(part.Hours))).Select(row => new SalesRow(
                    row.Days.First, row.Days.Last, row.Sum.Placed, row.Sum.Delivered, row.Sum.Revenue, row.Sum.Discount, row.Sum.DeliveryFees,
                    row.Sum.Collected)),
            ],
            Add([.. parts.SelectMany(part => part.Hours)]));
    }

    private static SalesTotal Add(IReadOnlyList<SalesHour> hours)
    {
        var (revenue, fees) = (hours.Sum(hour => hour.Revenue), hours.Sum(hour => hour.DeliveryFees));
        return new SalesTotal(
            hours.Sum(hour => hour.Placed), hours.Sum(hour => hour.Delivered), revenue, hours.Sum(hour => hour.Discount), fees, revenue + fees);
    }

    /// <summary>Each query fills in what it knows about an hour.</summary>
    private sealed record SalesHour(DateTime Date, int Hour) : IUtcHour
    {
        public int Placed { get; init; }

        public int Delivered { get; init; }

        public decimal Revenue { get; init; }

        public decimal Discount { get; init; }

        public decimal DeliveryFees { get; init; }
    }
}
