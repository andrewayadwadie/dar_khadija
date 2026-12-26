using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Reports;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reports;

/// <summary>What became of the orders that were placed in a period (015, US3, FR-004a).</summary>
public sealed record GetCancellationReport(PeriodQuery Period) : IQuery<CancellationReport>;

/// <param name="Placed">On these days. All other figures say what became of these orders until now.</param>
/// <param name="Open">Not delivered, cancelled or returned yet, so the rates can still change.</param>
/// <param name="CancelledRate">Of all orders placed. Null without any.</param>
/// <param name="ByReason">The most frequent first.</param>
/// <param name="Returned">Those that came back as a whole, at the door or later.</param>
/// <param name="ReturnedRate">Of the orders that were delivered or came back as a whole. Null without any.</param>
/// <param name="ReturnedLinesValue">
/// What the pieces that came back cost after the discount, also of orders that were kept in part, and of those that were
/// refused at the door and never paid for.
/// </param>
public sealed record CancellationReport(
    DateRange Range, int Placed, int Open, int Delivered, int Cancelled, decimal? CancelledRate, IReadOnlyList<CancelledFor> ByReason,
    int Returned, decimal? ReturnedRate, decimal ReturnedLinesValue);

public sealed record CancelledFor(CancelReason Reason, CancelledBy By, int Count);

public enum CancelledBy
{
    Customer = 1,
    Staff = 2,
}

internal sealed class GetCancellationReportHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetCancellationReport, CancellationReport>
{
    public async Task<Result<CancellationReport>> HandleAsync(GetCancellationReport query, CancellationToken cancellationToken)
    {
        var read = query.Period.Read(clock);
        return read.IsFailure ? read.Error : await ReadAsync(db, read.Value.Days, cancellationToken);
    }

    internal static async Task<CancellationReport> ReadAsync(IAppDbContext db, DaySpan days, CancellationToken cancellationToken)
    {
        var during = Moments.Of(days);
        var placed = db.Orders.AsNoTracking().Where(order => order.PlacedAt >= during.Start && order.PlacedAt < during.End);
        var groups = await placed.GroupBy(order => new { order.Status, order.CancelReason })
            .Select(orders => new { orders.Key.Status, orders.Key.CancelReason, Count = orders.Count() })
            .ToListAsync(cancellationToken);
        var returnedLinesValue = await placed
            .SelectMany(order => order.Items, (_, item) => new { item.ReturnedAt, Paid = item.LineTotal - item.Discount })
            .Where(line => line.ReturnedAt != null)
            .SumAsync(line => line.Paid, cancellationToken);

        int Count(params IEnumerable<OrderStatus> statuses) => groups.Where(group => statuses.Contains(group.Status)).Sum(group => group.Count);
        var (delivered, cancelled, returned) = (Count(OrderStatus.Delivered), Count(OrderStatus.Cancelled), Count(OrderStatus.Returned));
        var all = groups.Sum(group => group.Count);
        return new CancellationReport(
            DateRange.Of(days), all, Count(OrderPolicy.OpenStatuses), delivered, cancelled, Rate(cancelled, all),
            [
                .. groups.Where(group => group is { Status: OrderStatus.Cancelled, CancelReason: not null })
                    .OrderByDescending(group => group.Count).ThenBy(group => group.CancelReason)
                    .Select(group => new CancelledFor(group.CancelReason!.Value, WhoGives(group.CancelReason.Value), group.Count)),
            ],
            returned, Rate(returned, delivered + returned), returnedLinesValue);
    }

    private static decimal? Rate(int part, int whole) =>
        whole == 0 ? null : decimal.Round((decimal)part / whole, 4, MidpointRounding.AwayFromZero);

    private static CancelledBy WhoGives(CancelReason reason) =>
        CancelReasons.For(OrderActorType.Customer).Contains(reason) ? CancelledBy.Customer : CancelledBy.Staff;
}
