using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>For the tabs of the list and its hint about new orders. The dashboard asks again all the time (FR-009b, FR-010).</summary>
public sealed record CountOrders : IQuery<OrderCounts>;

/// <param name="ByStatus">Every status, also the ones without orders.</param>
/// <param name="Late">Pending for more than a day. They count as pending too.</param>
/// <param name="NewestId">Higher than before means that a new order came in. Null before the first one.</param>
public sealed record OrderCounts(IReadOnlyDictionary<OrderStatus, int> ByStatus, int Late, int? NewestId);

internal sealed class CountOrdersHandler(IAppDbContext db, IClock clock) : IQueryHandler<CountOrders, OrderCounts>
{
    public async Task<Result<OrderCounts>> HandleAsync(CountOrders query, CancellationToken cancellationToken)
    {
        var counted = await db.Orders.GroupBy(order => order.Status)
            .Select(group => new { Status = group.Key, Count = group.Count(), NewestId = group.Max(order => order.Id) })
            .ToDictionaryAsync(group => group.Status, cancellationToken);
        var late = await db.Orders.Late(clock.UtcNow).CountAsync(cancellationToken);
        return new OrderCounts(
            Enum.GetValues<OrderStatus>().ToDictionary(status => status, status => counted.GetValueOrDefault(status)?.Count ?? 0),
            late,
            counted.Count == 0 ? null : counted.Values.Max(group => group.NewestId));
    }
}
