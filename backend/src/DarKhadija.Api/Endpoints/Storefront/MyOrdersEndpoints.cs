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
    }
}
