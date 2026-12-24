using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Promotions.Admin;

/// <summary>One coupon with its status now and what it was limited to (012, US1).</summary>
public sealed record GetCoupon(int Id) : IQuery<CouponView>;

internal sealed class GetCouponHandler(IAppDbContext db, IClock clock) : IQueryHandler<GetCoupon, CouponView>
{
    public Task<Result<CouponView>> HandleAsync(GetCoupon query, CancellationToken cancellationToken) =>
        CouponViews.ReadAsync(db, query.Id, clock.UtcNow, cancellationToken);
}
