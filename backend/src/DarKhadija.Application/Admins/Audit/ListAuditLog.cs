using System.Text.Json;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Audit;

/// <param name="From">First day, in Cairo.</param>
/// <param name="To">Last day, in Cairo, included.</param>
public sealed record ListAuditLog(
    int? AdminId, AuditCategory? Category, string? EntityType, DateOnly? From, DateOnly? To, int Page, int PageSize)
    : IQuery<PagedList<AuditEntry>>;

/// <param name="AdminName">Null for an unknown email or a command run on the server.</param>
/// <param name="Changes">By field name. Null when the action says everything.</param>
public sealed record AuditEntry(
    long Id,
    DateTime CreatedAt,
    AuditCategory Category,
    string Action,
    int? AdminId,
    string? AdminName,
    string EntityType,
    string? EntityId,
    IReadOnlyDictionary<string, AuditChange>? Changes,
    string? Ip);

/// <param name="Old">Missing when the row was created.</param>
/// <param name="New">Missing when the row was deleted.</param>
public sealed record AuditChange(JsonElement? Old, JsonElement? New);

internal sealed class ListAuditLogValidator : AbstractValidator<ListAuditLog>
{
    /// <summary>Keeps the day calculation inside the dates .NET knows.</summary>
    private static readonly DateOnly LastDay = new(9000, 1, 1);

    public ListAuditLogValidator()
    {
        RuleFor(query => query.Category).IsInEnum();
        RuleFor(query => query.From).InclusiveBetween(new DateOnly(2000, 1, 1), LastDay);
        RuleFor(query => query.To).InclusiveBetween(new DateOnly(2000, 1, 1), LastDay);
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class ListAuditLogHandler(IAppDbContext db) : IQueryHandler<ListAuditLog, PagedList<AuditEntry>>
{
    public async Task<Result<PagedList<AuditEntry>>> HandleAsync(ListAuditLog query, CancellationToken cancellationToken)
    {
        var entries = db.AuditLogs.AsNoTracking();
        if (query.AdminId is { } adminId)
        {
            entries = entries.Where(entry => entry.AdminUserId == adminId);
        }

        if (query.Category is { } category)
        {
            entries = entries.Where(entry => entry.Category == category);
        }

        if (!string.IsNullOrEmpty(query.EntityType))
        {
            entries = entries.Where(entry => entry.EntityType == query.EntityType);
        }

        if (query.From is { } from)
        {
            var start = CairoTime.StartOf(from);
            entries = entries.Where(entry => entry.CreatedAt >= start);
        }

        if (query.To is { } to)
        {
            var end = CairoTime.StartOf(to.AddDays(1));
            entries = entries.Where(entry => entry.CreatedAt < end);
        }

        var page = await entries
            .OrderByDescending(entry => entry.CreatedAt).ThenByDescending(entry => entry.Id)
            .Select(entry => new
            {
                Entry = entry,
                AdminName = db.AdminUsers.Where(admin => admin.Id == entry.AdminUserId)
                    .Select(admin => admin.FullName).FirstOrDefault(),
            })
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);

        return new PagedList<AuditEntry>(
            [.. page.Items.Select(row => Map(row.Entry, row.AdminName))], page.Page, page.PageSize, page.Total);
    }

    private static AuditEntry Map(AuditLog entry, string? adminName) => new(
        entry.Id, entry.CreatedAt, entry.Category, entry.Action, entry.AdminUserId, adminName, entry.EntityType,
        entry.EntityId,
        entry.ChangesJson is { } json
            ? JsonSerializer.Deserialize<Dictionary<string, AuditChange>>(json, JsonSerializerOptions.Web)
            : null,
        entry.Ip);
}
