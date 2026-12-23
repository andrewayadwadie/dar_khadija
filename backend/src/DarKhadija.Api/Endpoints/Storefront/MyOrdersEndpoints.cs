using System.ComponentModel;
using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders.Customer;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <summary>A signed-in customer's own orders (011). Another customer's order is not found.</summary>
internal sealed class MyOrdersEndpoints : IEndpointGroup
{
    private const string LanguageHelp = "ar or en. Without it, Accept-Language decides.";

    public void Map(IEndpointRouteBuilder api)
    {
        var orders = api.MapCustomerGroup("/me/orders").WithTags("Customer account");

        orders.MapGet("", async (IDispatcher dispatcher, CancellationToken token, int page = 1) =>
                (await dispatcher.QueryAsync(new ListMyOrders(page), token)).ToHttpResult())
            .WithName("listMyOrders")
            .WithSummary("Her orders, the newest first, ten a page")
            .Produces<PagedList<MyOrderListItem>>();

        orders.MapGet("/{number}", async (
                    [Description("Such as DK-261224-0042.")] string number,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetMyOrder(number, context.Language()), token)).ToHttpResult())
            .WithName("getMyOrder")
            .WithSummary("One of her orders as she ordered it, with its statuses so far")
            .WithDescription("404 ORDER_NOT_FOUND, also for another customer's order.")
            .Produces<MyOrderView>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        orders.MapPost("/{number}/cancel", async (
                    [Description("Such as DK-261224-0042.")] string number,
                    CancelMyOrderBody body,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(number, context.Language()), token)).ToHttpResult())
            .WithName("cancelMyOrder")
            .WithSummary("Cancels one of her orders while it is pending, and answers with the order")
            .WithDescription("The reason is ChangedMind, WrongItems, WrongAddress, TakesTooLong or CustomerOther. 409 ORDER_NOT_CANCELLABLE once the shop has confirmed it, or when it was cancelled before; 404 ORDER_NOT_FOUND, also for another customer's order.")
            .Produces<MyOrderView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
    }
}
