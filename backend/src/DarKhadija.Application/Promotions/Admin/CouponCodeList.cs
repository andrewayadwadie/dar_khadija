using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders.Admin;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <summary>The codes of a batch as they were drawn (012, US5). A coupon with one code has no such list.</summary>
public sealed record ListCouponCodes(int Id, int Page, int PageSize) : IQuery<PagedList<CouponCodeRow>>;

/// <param name="OrderId">The order that used it. Null while nobody did, also after that order was cancelled.</param>
public sealed record CouponCodeRow(string Code, int? OrderId, string? OrderNumber);

/// <summary>All of them as a CSV file.</summary>
public sealed record ExportCouponCodes(int Id) : ICommand<byte[]>;

internal sealed class ListCouponCodesValidator : AbstractValidator<ListCouponCodes>
{
    public ListCouponCodesValidator()
    {
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class ListCouponCodesHandler(IAppDbContext db, CouponFiles files) : IQueryHandler<ListCouponCodes, PagedList<CouponCodeRow>>
{
    public async Task<Result<PagedList<CouponCodeRow>>> HandleAsync(ListCouponCodes query, CancellationToken cancellationToken) =>
        await files.FindAsync(query.Id, cancellationToken) is { CodePrefix: not null }
            ? await Rows(db, query.Id).ToPageAsync(query.Page, query.PageSize, cancellationToken)
            : CouponErrors.NotFound;

    /// <summary>Each code works once, so it has one order at most.</summary>
    internal static IQueryable<CouponCodeRow> Rows(IAppDbContext db, int couponId) =>
        from code in db.CouponCodes.AsNoTracking()
        join order in db.Orders.UsesOf(couponId) on code.Code equals order.CouponCode into orders
        from order in orders.DefaultIfEmpty()
        where code.CouponId == couponId
        orderby code.Id
        select new CouponCodeRow(code.Code, order == null ? null : order.Id, order == null ? null : order.Number);
}

internal sealed class ExportCouponCodesHandler(IAppDbContext db, CouponFiles files) : ICommandHandler<ExportCouponCodes, byte[]>
{
    public async Task<Result<byte[]>> HandleAsync(ExportCouponCodes command, CancellationToken cancellationToken)
    {
        if (await files.FindAsync(command.Id, cancellationToken) is not { CodePrefix: not null } coupon)
        {
            return CouponErrors.NotFound;
        }

        // A thousand at most (CouponCode.MaxPerBatch).
        var rows = await ListCouponCodesHandler.Rows(db, command.Id).ToListAsync(cancellationToken);
        var csv = new CsvWriter();
        csv.Row("الكود", "رقم الطلب");
        foreach (var row in rows)
        {
            csv.Row(row.Code, row.OrderNumber);
        }

        var recorded = await files.RecordAsync(AuditActions.CouponCodesExported, coupon, rows.Count, cancellationToken);
        return recorded.IsFailure ? recorded.Error : csv.ToBytes();
    }
}
