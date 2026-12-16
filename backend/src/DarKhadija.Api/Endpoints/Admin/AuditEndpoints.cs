using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Admins.Audit;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Api.Endpoints.Admin;

internal sealed class AuditEndpoints : IEndpointGroup
{
    private const int DefaultPageSize = 24;

    public void Map(IEndpointRouteBuilder api) => api
        .MapAdminGroup("/audit-log").WithTags("Audit log").RequirePermission(Permissions.AuditRead)
        .MapGet("", async (
                int? adminId, AuditCategory? category, string? entityType, DateOnly? from, DateOnly? to,
                IDispatcher dispatcher, CancellationToken token, int page = 1, int pageSize = DefaultPageSize) =>
            (await dispatcher.QueryAsync(
                new ListAuditLog(adminId, category, entityType, from, to, page, pageSize), token)).ToHttpResult())
        .WithName("listAuditLog")
        .WithSummary("Who did what and when, newest first; from and to are whole days in Cairo")
        .Produces<PagedList<AuditEntry>>();
}
