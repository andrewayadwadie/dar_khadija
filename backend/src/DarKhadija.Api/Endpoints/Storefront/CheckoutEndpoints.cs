using System.ComponentModel;
using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Checkout;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <summary>From the bag to an order, paid on delivery (011). For signed-in customers only.</summary>
internal sealed class CheckoutEndpoints : IEndpointGroup
{
    private const int MaxBodyBytes = 16 * 1024;

    private const string LanguageHelp = "ar or en. Without it, Accept-Language decides.";

    public void Map(IEndpointRouteBuilder api)
    {
        var checkout = api.MapCustomerGroup("/checkout").WithTags("Checkout");

        checkout.MapGet("", async (
                    [FromQuery, Description("Where the order goes. Without it there is no shipping and no total.")] int? governorateId,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCheckout(governorateId, context.Language()), token)).ToHttpResult())
            .WithName("getCheckout")
            .WithSummary("What her bag costs, delivered, and whether she can order it")
            .WithDescription("Lines are as in GET /cart; those that cannot be bought are in leftOut and stay in the bag. blockedBy says that she has too many open orders or that the total is above maxTotal. It changes nothing. 409 GOVERNORATE_NOT_SERVED when the shop does not deliver there.")
            .Produces<CheckoutView>()
            .ProducesProblem(StatusCodes.Status409Conflict);

        checkout.MapPost("/place-order", async (
                    PlaceOrderBody body,
                    [FromQuery, Description("ar or en: the language of messages about the order. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                {
                    var placed = await dispatcher.SendAsync(body.ToCommand(context.Language()), token);
                    return placed is { IsSuccess: true, Value.IsNew: true }
                        ? Results.Json(placed.Value, statusCode: StatusCodes.Status201Created)
                        : placed.ToHttpResult();
                })
            .RequireRateLimiting(CustomerRateLimits.PlaceOrder)
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("placeOrder")
            .WithSummary("Orders what can be bought of her bag, paid on delivery")
            .WithDescription("Send what GET /checkout showed as seen; it is only compared. 201 with a new order, 200 with the same one when the idempotencyKey was used before. 409 OUT_OF_STOCK, BAG_CHANGED or PRICE_CHANGED when something is not as she saw it: read GET /checkout again and let her confirm, with the same key. Also 409 CART_EMPTY, TOO_MANY_OPEN_ORDERS, COD_LIMIT_EXCEEDED, GOVERNORATE_NOT_SERVED and CONCURRENCY_CONFLICT (try once more with the same key), 404 ADDRESS_NOT_FOUND, 403 CUSTOMER_BLOCKED and 429 RATE_LIMITED. A refusal changes nothing.")
            .Produces<PlacedOrder>()
            .Produces<PlacedOrder>(StatusCodes.Status201Created)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);
    }
}
