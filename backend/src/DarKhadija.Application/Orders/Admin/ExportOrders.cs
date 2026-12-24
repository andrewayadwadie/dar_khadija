using System.Globalization;
using System.Text.Json;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Admin;

public sealed record ExportOrders(
    OrderStatus? Status = null, bool? Late = null, DateOnly? From = null, DateOnly? To = null,
    int? GovernorateId = null, string? Q = null) : ICommand<byte[]>;

internal sealed class ExportOrdersValidator : AbstractValidator<ExportOrders>
{
    public ExportOrdersValidator()
    {
        RuleFor(command => command.Status).IsInEnum();
        RuleFor(command => command.From).InclusiveBetween(OrderFilter.FirstDay, OrderFilter.LastDay);
        RuleFor(command => command.To).InclusiveBetween(OrderFilter.FirstDay, OrderFilter.LastDay);
        RuleFor(command => command.GovernorateId).GreaterThan(0);
        RuleFor(command => command.Q).MaximumLength(OrderFilter.MaxTextLength);
    }
}

internal sealed class ExportOrdersHandler(IAppDbContext db, ICurrentAdmin admin, IClock clock)
    : ICommandHandler<ExportOrders, byte[]>
{
    private const int Limit = 10_000;

    private static readonly Error TooLarge = new(
        "EXPORT_TOO_LARGE", "Choose a shorter period to export at most 10,000 orders.", ErrorType.Conflict);

    public async Task<Result<byte[]>> HandleAsync(ExportOrders command, CancellationToken cancellationToken)
    {
        if (admin.Id is not { } adminId)
        {
            return AdminErrors.SessionEnded;
        }

        var filter = new OrderFilter(command.Status, command.Late, command.From, command.To, command.GovernorateId, command.Q);
        var rows = await db.Orders.AsNoTracking().Matching(filter, db, clock.UtcNow)
            .OrderByDescending(order => order.PlacedAt).ThenByDescending(order => order.Id)
            .Take(Limit + 1)
            .Select(order => new
            {
                order.Number,
                order.Status,
                order.PlacedAt,
                Governorate = order.GovernorateName.Ar,
                order.RecipientName,
                order.RecipientPhone,
                order.Subtotal,
                order.Discount,
                order.ShippingFee,
                order.Total,
                order.AmountToCollect,
                order.CouponCode,
            })
            .ToListAsync(cancellationToken);
        if (rows.Count > Limit)
        {
            return TooLarge;
        }

        var csv = new CsvWriter();
        csv.Row(
            "رقم الطلب", "الحالة", "تاريخ الطلب", "المحافظة", "المستلمة", "هاتف المستلمة",
            "المجموع الفرعي (EGP)", "الخصم (EGP)", "رسوم التوصيل (EGP)", "الإجمالي (EGP)", "المبلغ المطلوب تحصيله (EGP)", "كود الخصم");
        foreach (var row in rows)
        {
            csv.Row(
                row.Number, row.Status.ToString(),
                CairoTime.DateAt(row.PlacedAt).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                row.Governorate, row.RecipientName, CsvWriter.Phone(row.RecipientPhone?.Value),
                Money(row.Subtotal), Money(row.Discount), Money(row.ShippingFee), Money(row.Total), Money(row.AmountToCollect),
                row.CouponCode);
        }

        var changes = new Dictionary<string, object>
        {
            ["count"] = new { @new = rows.Count },
        };
        if (command.Status is { } status)
        {
            changes["status"] = new { @new = status.ToString() };
        }

        if (command.Late is { } late)
        {
            changes["late"] = new { @new = late };
        }

        if (command.From is { } from)
        {
            changes["from"] = new { @new = from };
        }

        if (command.To is { } to)
        {
            changes["to"] = new { @new = to };
        }

        if (command.GovernorateId is { } governorateId)
        {
            changes["governorateId"] = new { @new = governorateId };
        }

        db.AuditLogs.Add(new AuditLog(
            AuditCategory.Change, AuditActions.OrdersExported, nameof(Order), null, adminId, admin.Ip,
            clock.UtcNow, JsonSerializer.Serialize(changes)));
        await db.SaveChangesAsync(cancellationToken);
        return csv.ToBytes();
    }

    private static string Money(decimal value) => value.ToString("0.00", CultureInfo.InvariantCulture);
}
