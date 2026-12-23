using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Orders.Admin;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Admin;

internal sealed class OrderFilesEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var orders = api.MapAdminGroup("/orders").WithTags("Orders").RequirePermission(Permissions.OrdersRead);

        orders.MapGet("/{id:int}/print", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetOrderPrint(id), token)).ToHttpResult())
            .WithName("getOrderPrint")
            .WithSummary("Order data for the invoice and packing slip, with the number as a PNG QR code")
            .Produces<OrderPrintView>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        orders.MapPost("/export", async (ExportOrders body, IDispatcher dispatcher, CancellationToken token) =>
            {
                var csv = await dispatcher.SendAsync(body, token);
                return csv.IsSuccess
                    ? Results.File(csv.Value, "text/csv; charset=utf-8", "dar-khadija-orders.csv")
                    : csv.ToHttpResult();
            })
            .WithMetadata(new RequestSizeLimitAttribute(4096))
            .WithName("exportOrders")
            .WithSummary("Exports up to 10,000 matching orders to UTF-8 CSV")
            .Produces<string>(contentType: "text/csv")
            .ProducesProblem(StatusCodes.Status409Conflict);
    }
}
