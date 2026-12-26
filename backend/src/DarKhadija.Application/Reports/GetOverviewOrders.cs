using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reports;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reports;

/// <summary>The first and the last day that an answer is about, in Cairo, both included.</summary>
public sealed record DateRange(DateOnly From, DateOnly To)
{
    internal static DateRange Of(DaySpan days) => new(days.First, days.Last);
}

/// <summary>A number of a period, and of the period before it.</summary>
/// <param name="Previous">Until the same time of day when the period ends today, because today is not over (FR-001c).</param>
public sealed record CountFigure(int Value, int Previous);

/// <summary>How many orders were placed (015, US1). It is all that order staff see of a period.</summary>
public sealed record GetOverviewOrders(PeriodQuery Period) : IQuery<OverviewOrders>;

/// <param name="IsComparedUntilNow">The period before ends at this time of day, because the period ends today.</param>
/// <param name="Placed">Every order, whatever happened to it since.</param>
public sealed record OverviewOrders(DateRange Range, DateTime TakenAt, bool IsComparedUntilNow, CountFigure Placed);

internal sealed class GetOverviewOrdersHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetOverviewOrders, OverviewOrders>
{
    public async Task<Result<OverviewOrders>> HandleAsync(GetOverviewOrders query, CancellationToken cancellationToken)
    {
        var read = query.Period.Read(clock);
        if (read.IsFailure)
        {
            return read.Error;
        }

        var takenAt = clock.UtcNow;
        return new OverviewOrders(DateRange.Of(read.Value.Days), takenAt, read.Value.IsComparedUntilNow, new CountFigure(
            await CountAsync(Moments.Of(read.Value.Days), cancellationToken), await CountAsync(Moments.Before(read.Value), cancellationToken)));
    }

    private Task<int> CountAsync(Moments during, CancellationToken cancellationToken) =>
        db.Orders.CountAsync(order => order.PlacedAt >= during.Start && order.PlacedAt < during.End, cancellationToken);
}
