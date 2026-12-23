using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Settings.Governorates;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>Order filters include governorates that no longer serve new orders.</summary>
internal sealed class OrderGovernoratesEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api) => api
        .MapAdminGroup("/orders").WithTags("Orders").RequirePermission(Permissions.OrdersRead)
        .MapGet("/governorates", async (IDispatcher dispatcher, CancellationToken token) =>
            (await dispatcher.QueryAsync(new ListGovernorates(), token)).ToHttpResult(
                rows => rows.Select(row => new OrderGovernorate(row.Id, row.NameAr, row.NameEn)).ToArray()))
        .WithName("listOrderGovernorates")
        .WithSummary("Governorate names for filtering current and historical orders")
        .Produces<IReadOnlyList<OrderGovernorate>>();
}

public sealed record OrderGovernorate(int Id, string NameAr, string NameEn);
