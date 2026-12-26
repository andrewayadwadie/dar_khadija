using System.Globalization;
using System.Text.Json;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Orders.Admin;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Admin;

/// <summary>
/// The customers of the list with the same search and filters, as a CSV file for the Owner (015, FR-005). It has no birth
/// date, gender or address, and she did not agree to marketing messages when she registered.
/// </summary>
/// <inheritdoc cref="ListCustomers"/>
public sealed record ExportCustomers(
    string? Q = null, Gender? Gender = null, int? AgeFrom = null, int? AgeTo = null, bool? HasOrders = null, bool? IsBlocked = null,
    DateOnly? RegisteredFrom = null, DateOnly? RegisteredTo = null) : ICommand<byte[]>, ICustomerFilter;

internal sealed class ExportCustomersValidator : AbstractValidator<ExportCustomers>
{
    public ExportCustomersValidator() => this.AddFilterRules();
}

internal sealed class ExportCustomersHandler(IAppDbContext db, ICurrentAdmin admin, IClock clock)
    : ICommandHandler<ExportCustomers, byte[]>
{
    private const int Limit = 10_000;

    private static readonly Error TooLarge = new(
        "EXPORT_TOO_LARGE", "Narrow the search or the filters to export at most 10,000 customers.", ErrorType.Conflict);

    public async Task<Result<byte[]>> HandleAsync(ExportCustomers command, CancellationToken cancellationToken)
    {
        if (admin.Id is not { } adminId)
        {
            return AdminErrors.SessionEnded;
        }

        var now = clock.UtcNow;
        var rows = await db.Customers.AsNoTracking().Matching(command.Read(), db, CairoTime.DateAt(now))
            .OrderByDescending(customer => customer.CreatedAt).ThenByDescending(customer => customer.Id)
            .Take(Limit + 1).WithOrders(db)
            .Select(row => new
            {
                row.Customer.Id,
                row.Customer.FullName,
                row.Customer.Phone,
                row.Customer.Email,
                row.Orders,
                row.TotalSpent,
                row.LastOrderAt,
                row.Customer.CreatedAt,
                row.Customer.IsBlocked,
            })
            .OrderByDescending(row => row.CreatedAt).ThenByDescending(row => row.Id)
            .ToListAsync(cancellationToken);
        if (rows.Count > Limit)
        {
            return TooLarge;
        }

        var csv = new CsvWriter();
        csv.Row(
            "الاسم", "الهاتف", "البريد الإلكتروني", "عدد الطلبات", "إجمالي المشتريات (EGP)", "آخر طلب", "تاريخ التسجيل", "محظورة");
        foreach (var row in rows)
        {
            csv.Row(
                row.FullName, CsvWriter.Phone(row.Phone?.Value), row.Email?.Value, row.Orders.ToString(CultureInfo.InvariantCulture),
                row.TotalSpent.ToString("0.00", CultureInfo.InvariantCulture), Day(row.LastOrderAt), Day(row.CreatedAt),
                row.IsBlocked ? "نعم" : "لا");
        }

        // Not what was searched or filtered by: it can be a name or a phone.
        db.AuditLogs.Add(new AuditLog(
            AuditCategory.Change, AuditActions.CustomersExported, nameof(Customer), null, adminId, admin.Ip, now,
            JsonSerializer.Serialize(new { count = new { @new = rows.Count } })));
        await db.SaveChangesAsync(cancellationToken);
        return csv.ToBytes();
    }

    private static string? Day(DateTime? moment) =>
        moment is { } at ? CairoTime.DateAt(at).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : null;
}
