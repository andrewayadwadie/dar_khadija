using System.Text.Json;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <summary>What the two files of a coupon share: which coupon it is, and the audit entry that says who took one.</summary>
internal sealed class CouponFiles(IAppDbContext db, ICurrentAdmin admin, IClock clock)
{
    /// <summary>Its code or prefix, or null when there is no such coupon.</summary>
    public Task<CouponName?> FindAsync(int id, CancellationToken cancellationToken) => db.Coupons.AsNoTracking()
        .Where(coupon => coupon.Id == id).Select(coupon => new CouponName(coupon.Id, coupon.Code, coupon.CodePrefix))
        .SingleOrDefaultAsync(cancellationToken);

    /// <param name="action">One of <see cref="AuditActions"/>.</param>
    /// <param name="count">The rows of the file.</param>
    public async Task<Result> RecordAsync(string action, CouponName coupon, int count, CancellationToken cancellationToken)
    {
        if (admin.Id is not { } adminId)
        {
            return AdminErrors.SessionEnded;
        }

        var changes = new Dictionary<string, object> { ["count"] = new { @new = count } };
        changes[coupon.CodePrefix is null ? "code" : "codePrefix"] = new { @new = coupon.CodePrefix ?? coupon.Code };
        db.AuditLogs.Add(new AuditLog(
            AuditCategory.Change, action, nameof(Coupon), $"{coupon.Id}", adminId, admin.Ip, clock.UtcNow, JsonSerializer.Serialize(changes)));
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }
}

internal sealed record CouponName(int Id, string? Code, string? CodePrefix);
