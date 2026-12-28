using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Orders.Admin;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>
/// Finding orders and working on them (011, US3). Every change sends the version that was read, and answers with the
/// order as it is now.
/// </summary>
internal sealed class OrdersEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var orders = api.MapAdminGroup("/orders").WithTags("Orders").RequirePermission(Permissions.OrdersRead);

        orders.MapPost("/search", async (SearchOrders body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(body, token)).ToHttpResult())
            .WithName("searchOrders")
            .WithSummary("Orders newest first, by status, lateness, day in Cairo, governorate, number, phone or name")
            .WithDescription("A read. It is a POST so that names and phones are never part of an address.")
            .Produces<PagedList<AdminOrderRow>>();

        orders.MapGet("/counts", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new CountOrders(), token)).ToHttpResult())
            .WithName("countOrders")
            .WithSummary("How many orders each status has, how many are late, and the id of the newest one")
            .Produces<OrderCounts>();

        orders.MapGet("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetOrder(id), token)).ToHttpResult())
            .WithName("getOrder")
            .WithSummary("Everything about an order, with its history and what can be done next")
            .Produces<AdminOrderView>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        orders.MapGet("/{id:int}/delivery-quote", async (int id, int governorateId, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new QuoteDelivery(id, governorateId), token)).ToHttpResult())
            .WithName("quoteDelivery")
            .WithSummary("The fee and total if the order went to this governorate (409 GOVERNORATE_NOT_SERVED, ORDER_DELIVERY_LOCKED)")
            .Produces<DeliveryQuote>()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        orders.MapPatch("/{id:int}/status", async (int id, ChangeOrderStatusBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .WithName("changeOrderStatus")
            .WithSummary("Takes the next step or cancels, which puts the stock back (409 ORDER_STATUS_INVALID, CONCURRENCY_CONFLICT)")
            .IsChange();

        orders.MapPost("/{id:int}/returns", async (int id, ReturnOrderLinesBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .WithName("returnOrderLines")
            .WithSummary("Takes whole lines back from a sent order (409 ORDER_LINE_NOT_RETURNABLE, ORDER_STATUS_INVALID, CONCURRENCY_CONFLICT)")
            .IsChange();

        orders.MapPut("/{id:int}/delivery", async (int id, CorrectDeliveryBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .WithName("correctDelivery")
            .WithSummary("Replaces recipient and address until the order is shipped (409 PRICE_CHANGED when the total is not seenTotal, "
                + "ORDER_DELIVERY_LOCKED, GOVERNORATE_NOT_SERVED, CONCURRENCY_CONFLICT)")
            .IsChange();

        orders.MapPut("/{id:int}/note", async (int id, UpdateOrderNoteBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .WithName("updateOrderNote")
            .WithSummary("Replaces the staff's note, which the customer never sees (409 CONCURRENCY_CONFLICT)")
            .IsChange();

        orders.MapPost("/{id:int}/notifications/{type}/resend", async (int id, string type, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new ResendOrderNotification(id, type), token)).ToHttpResult())
            .WithName("resendOrderNotification")
            .WithSummary("Sends a WhatsApp message about the order again after it failed (404 NOTIFICATION_NOT_FOUND, "
                + "409 NOTIFICATION_NOT_FAILED, NOTIFICATION_OUTDATED)")
            .IsChange();
    }
}

internal static class OrderChangeRoutes
{
    /// <summary>What every change of an order has in common.</summary>
    public static void IsChange(this RouteHandlerBuilder route) => route
        .RequirePermission(Permissions.OrdersWrite)
        .Produces<AdminOrderView>()
        .ProducesProblem(StatusCodes.Status404NotFound)
        .ProducesProblem(StatusCodes.Status409Conflict);
}
