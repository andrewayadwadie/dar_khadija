using System.Globalization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders.Admin;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <summary>The orders that have a coupon, newest first, also cancelled ones (012, US4). Never a phone (FR-006).</summary>
public sealed record ListCouponUses(int Id, int Page, int PageSize) : IQuery<PagedList<CouponUseRow>>;

/// <param name="CustomerName">Null after she deleted her account.</param>
/// <param name="Code">The one she typed, of a batch too.</param>
/// <param name="Discount">As the order was placed, without the delivery.</param>
/// <param name="ShippingDiscount">The delivery that a free-shipping coupon paid for.</param>
public sealed record CouponUseRow(
    int OrderId, string OrderNumber, string? CustomerName, DateTime PlacedAt, string Code, decimal Discount, decimal ShippingDiscount,
    OrderStatus OrderStatus);

/// <summary>The same rows as a CSV file.</summary>
public sealed record ExportCouponUses(int Id) : ICommand<byte[]>;

internal sealed class ListCouponUsesValidator : AbstractValidator<ListCouponUses>
{
    public ListCouponUsesValidator()
    {
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class ListCouponUsesHandler(IAppDbContext db) : IQueryHandler<ListCouponUses, PagedList<CouponUseRow>>
{
    public async Task<Result<PagedList<CouponUseRow>>> HandleAsync(ListCouponUses query, CancellationToken cancellationToken) =>
        await db.Coupons.AnyAsync(coupon => coupon.Id == query.Id, cancellationToken)
            ? await Rows(db, query.Id).ToPageAsync(query.Page, query.PageSize, cancellationToken)
            : CouponErrors.NotFound;

    internal static IQueryable<CouponUseRow> Rows(IAppDbContext db, int couponId) =>
        from order in db.Orders.AsNoTracking()
        join customer in db.Customers on order.CustomerId equals customer.Id
        where order.CouponId == couponId
        orderby order.PlacedAt descending, order.Id descending
        select new CouponUseRow(
            order.Id, order.Number, customer.FullName, order.PlacedAt, order.CouponCode!, order.Discount, order.ShippingDiscount, order.Status);
}

internal sealed class ExportCouponUsesHandler(IAppDbContext db, CouponFiles files) : ICommandHandler<ExportCouponUses, byte[]>
{
    private const int Limit = 10_000;

    private static readonly Error TooLarge = new(
        "EXPORT_TOO_LARGE", "A file has at most 10,000 uses, and this coupon has more.", ErrorType.Conflict);

    public async Task<Result<byte[]>> HandleAsync(ExportCouponUses command, CancellationToken cancellationToken)
    {
        if (await files.FindAsync(command.Id, cancellationToken) is not { } coupon)
        {
            return CouponErrors.NotFound;
        }

        var rows = await ListCouponUsesHandler.Rows(db, command.Id).Take(Limit + 1).ToListAsync(cancellationToken);
        if (rows.Count > Limit)
        {
            return TooLarge;
        }

        var csv = new CsvWriter();
        csv.Row("رقم الطلب", "الحالة", "تاريخ الطلب", "العميلة", "الكود", "الخصم (EGP)", "الشحن المجاني (EGP)");
        foreach (var row in rows)
        {
            csv.Row(
                row.OrderNumber, row.OrderStatus.ToString(),
                CairoTime.DateAt(row.PlacedAt).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                row.CustomerName ?? "عميلة محذوفة", row.Code, Money(row.Discount), Money(row.ShippingDiscount));
        }

        var recorded = await files.RecordAsync(AuditActions.CouponUsesExported, coupon, rows.Count, cancellationToken);
        return recorded.IsFailure ? recorded.Error : csv.ToBytes();
    }

    private static string Money(decimal value) => value.ToString("0.00", CultureInfo.InvariantCulture);
}
