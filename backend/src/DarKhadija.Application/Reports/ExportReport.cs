using System.Globalization;
using System.Text.Json;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Orders.Admin;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Reports;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reports;

public enum ReportKind : byte
{
    Sales = 1,
    Categories = 2,
    Products = 3,
    Governorates = 4,
    Coupons = 5,
    Cancellations = 6,
}

/// <summary>
/// One of the reports as a CSV file with all of its rows (015, US3, FR-004). It has no row with the total, because a sum
/// in the spreadsheet would count everything twice.
/// </summary>
/// <param name="GroupBy">Only for <see cref="ReportKind.Sales"/>. Days without it.</param>
/// <inheritdoc cref="PeriodQuery"/>
public sealed record ExportReport(
    ReportKind Report, PeriodChoice Period, DateOnly? From = null, DateOnly? To = null, DayGroup? GroupBy = null) : ICommand<byte[]>;

internal sealed class ExportReportValidator : AbstractValidator<ExportReport>
{
    public ExportReportValidator()
    {
        RuleFor(command => command.Report).IsInEnum();
        RuleFor(command => command.GroupBy).IsInEnum();
        RuleFor(command => command.GroupBy).Null().When(command => command.Report is not ReportKind.Sales)
            .WithMessage("Only with the report Sales.");
    }
}

internal sealed class ExportReportHandler(IAppDbContext db, ICurrentAdmin admin, IClock clock) : ICommandHandler<ExportReport, byte[]>
{
    private const int Limit = 10_000;

    private static readonly Error TooLarge = new(
        "EXPORT_TOO_LARGE", "Choose a shorter period to export at most 10,000 rows.", ErrorType.Conflict);

    public async Task<Result<byte[]>> HandleAsync(ExportReport command, CancellationToken cancellationToken)
    {
        if (admin.Id is not { } adminId)
        {
            return AdminErrors.SessionEnded;
        }

        var read = new PeriodQuery(command.Period, command.From, command.To).Read(clock);
        if (read.IsFailure)
        {
            return read.Error;
        }

        var days = read.Value.Days;
        var groupBy = command.GroupBy ?? DayGroup.Day;
        var (heading, rows) = command.Report switch
        {
            ReportKind.Sales => Sales(await GetSalesReportHandler.ReadAsync(db, days, groupBy, cancellationToken)),
            ReportKind.Categories => Categories(await GetCategoryReportHandler.ReadAsync(db, days, cancellationToken)),
            ReportKind.Products => Products(
                await SoldProducts.BestFirst(db, Moments.Of(days)).Take(Limit + 1).ToListAsync(cancellationToken)),
            ReportKind.Governorates => Governorates(await GetGovernorateReportHandler.ReadAsync(db, days, cancellationToken)),
            ReportKind.Coupons => Coupons(await GetCouponSalesReportHandler.ReadAsync(db, days, cancellationToken)),
            _ => Cancellations(await GetCancellationReportHandler.ReadAsync(db, days, cancellationToken)),
        };
        if (rows.Count > Limit)
        {
            return TooLarge;
        }

        var csv = new CsvWriter();
        csv.Row(heading);
        rows.ForEach(csv.Row);

        var changes = new Dictionary<string, object>
        {
            ["report"] = new { @new = command.Report.ToString() },
            ["from"] = new { @new = days.First },
            ["to"] = new { @new = days.Last },
        };
        if (command.Report is ReportKind.Sales)
        {
            changes["groupBy"] = new { @new = groupBy.ToString() };
        }

        changes["count"] = new { @new = rows.Count };
        db.AuditLogs.Add(new AuditLog(
            AuditCategory.Change, AuditActions.ReportExported, "Report", null, adminId, admin.Ip, clock.UtcNow, JsonSerializer.Serialize(changes)));
        await db.SaveChangesAsync(cancellationToken);
        return csv.ToBytes();
    }

    private static Table Sales(SalesReport report) => new(
        ["من", "إلى", "الطلبات الجديدة", "تم توصيلها", "المبيعات (EGP)", "الخصم (EGP)", "رسوم التوصيل (EGP)", "المبلغ المحصّل (EGP)"],
        [
            .. report.Rows.Select(row => new[]
            {
                Day(row.From), Day(row.To), Number(row.Placed), Number(row.Delivered), Money(row.Revenue), Money(row.Discount),
                Money(row.DeliveryFees), Money(row.Collected),
            }),
        ]);

    /// <summary>A main category has a row only for the products that are directly in it. The others are in the rows of its subcategories.</summary>
    private static Table Categories(CategoryReport report)
    {
        List<string?[]> rows = [];
        foreach (var main in report.Rows)
        {
            if (main.Direct.Pieces > 0)
            {
                rows.Add([main.NameAr, null, Number(main.Direct.Pieces), Money(main.Direct.Revenue)]);
            }

            rows.AddRange(main.Children.Select(child => new[] { main.NameAr, child.NameAr, Number(child.Pieces), Money(child.Revenue) }));
        }

        return new Table(["القسم الرئيسي", "القسم الفرعي", "القطع", "المبيعات (EGP)"], rows);
    }

    private static Table Products(IEnumerable<ProductSales> products) => new(
        ["المنتج", "القطع", "المبيعات (EGP)"],
        [.. products.Select(product => new[] { product.NameAr ?? product.NameEn, Number(product.Pieces), Money(product.Revenue) })]);

    private static Table Governorates(GovernorateReport report) => new(
        ["المحافظة", "الطلبات", "المبيعات (EGP)", "رسوم التوصيل (EGP)"],
        [.. report.Rows.Select(row => new[] { row.NameAr, Number(row.Orders), Money(row.Revenue), Money(row.DeliveryFees) })]);

    private static Table Coupons(CouponSalesReport report) => new(
        ["الكوبون", "الطلبات", "الخصم (EGP)", "شحن مجاني (EGP)", "المبيعات (EGP)"],
        [
            .. report.Rows.Select(row => new[]
            {
                row.Code ?? "بدون كوبون", Number(row.Orders), Money(row.Discount), Money(row.WaivedDelivery), Money(row.Revenue),
            }),
        ]);

    /// <summary>The figures of the screen and its reasons below each other. The rates are not in it: nobody can add them up.</summary>
    private static Table Cancellations(CancellationReport report) => new(
        ["البيان", "العدد", "القيمة (EGP)"],
        [
            ["الطلبات الجديدة", Number(report.Placed), null],
            ["ما زالت مفتوحة", Number(report.Open), null],
            ["تم توصيلها", Number(report.Delivered), null],
            ["ملغية", Number(report.Cancelled), null],
            ["مرتجعة بالكامل", Number(report.Returned), null],
            ["قيمة القطع المرتجعة", null, Money(report.ReturnedLinesValue)],
            .. report.ByReason.Select(row => new[]
            {
                $"سبب الإلغاء: {Name(row.Reason)} ({(row.By is CancelledBy.Customer ? "العميلة" : "المتجر")})", Number(row.Count), null,
            }),
        ]);

    private static string Name(CancelReason reason) => reason switch
    {
        CancelReason.ChangedMind => "غيّرت رأيها",
        CancelReason.WrongItems => "قطع غير مناسبة",
        CancelReason.WrongAddress => "عنوان غير صحيح",
        CancelReason.TakesTooLong => "التوصيل يستغرق وقتاً طويلاً",
        CancelReason.NoAnswer => "عدم الرد",
        CancelReason.CustomerAsked => "طلبت العميلة الإلغاء",
        CancelReason.OutOfStock => "نفاد المخزون",
        CancelReason.Suspicious => "طلب مشبوه",
        CancelReason.CustomerOther or CancelReason.StaffOther => "سبب آخر",
        _ => throw new ArgumentOutOfRangeException(nameof(reason), reason, null),
    };

    private static string Day(DateOnly day) => day.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static string Number(int count) => count.ToString(CultureInfo.InvariantCulture);

    private static string Money(decimal amount) => amount.ToString("0.00", CultureInfo.InvariantCulture);

    private sealed record Table(string[] Heading, List<string?[]> Rows);
}
