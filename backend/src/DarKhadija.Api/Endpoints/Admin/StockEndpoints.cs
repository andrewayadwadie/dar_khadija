using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Catalog.Variants;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>Stock adjustments, a variant's stock history and the low-stock list (FR-009, FR-010).</summary>
internal sealed class StockEndpoints : IEndpointGroup
{
    private const int DefaultPageSize = 24;

    public void Map(IEndpointRouteBuilder api)
    {
        var admin = api.MapAdminGroup("").WithTags("Catalog").RequirePermission(Permissions.CatalogRead);

        admin.MapPost("/variants/{id:int}/stock-adjust", async (int id, StockAdjustBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("adjustStock")
            .WithSummary("Adds to or takes from a variant's stock with a reason (400 STOCK_NEGATIVE)")
            .Produces<StockAdjusted>();

        admin.MapGet("/variants/{id:int}/stock-history", async (int id, IDispatcher dispatcher, CancellationToken token, int page = 1, int pageSize = DefaultPageSize) =>
                (await dispatcher.QueryAsync(new GetStockHistory(id, page, pageSize), token)).ToHttpResult())
            .WithName("getStockHistory")
            .WithSummary("Every stock movement of the variant, newest first")
            .Produces<PagedList<StockMovementView>>();

        admin.MapGet("/stock/low", async (IDispatcher dispatcher, CancellationToken token, int page = 1, int pageSize = DefaultPageSize) =>
                (await dispatcher.QueryAsync(new ListLowStock(page, pageSize), token)).ToHttpResult())
            .WithName("listLowStock")
            .WithSummary("Variants still offered with less stock than the shop's threshold, out of stock first")
            .Produces<PagedList<LowStockItem>>();
    }
}
