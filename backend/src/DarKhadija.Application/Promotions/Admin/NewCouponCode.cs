using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <summary>A code such as DK-7KQ4M2 that no coupon has. It is not kept for her: saving looks again.</summary>
public sealed record NewCouponCode : IQuery<FreeCouponCode>;

public sealed record FreeCouponCode(string Code);

internal sealed class NewCouponCodeHandler(IAppDbContext db) : IQueryHandler<NewCouponCode, FreeCouponCode>
{
    public async Task<Result<FreeCouponCode>> HandleAsync(NewCouponCode query, CancellationToken cancellationToken)
    {
        string code;
        do
        {
            code = CouponCode.Draw(CouponCode.DefaultPrefix, count: 1).Single();
        }
        while (await db.CouponCodes.AnyAsync(known => known.Code == code, cancellationToken));

        return new FreeCouponCode(code);
    }
}
