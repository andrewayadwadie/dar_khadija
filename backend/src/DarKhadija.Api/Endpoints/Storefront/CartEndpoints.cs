using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Api.Shopping;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Shopping;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <param name="Quantity">The line's new total.</param>
public sealed record UpdateCartLineBody(int Quantity);

internal sealed class CartEndpoints : IEndpointGroup
{
    private const int MaxBodyBytes = 1024;

    private const string LanguageHelp = "ar or en. Without it, Accept-Language decides.";

    public void Map(IEndpointRouteBuilder api)
    {
        api.MapGet("/cart", async (
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCart(context.Language()), token)).ToHttpResult())
            .NoStore()
            .WithName("getCart")
            .WithTags("Storefront")
            .WithSummary("The bag at current prices and stock, newest line first")
            .WithDescription("Empty without a guest cookie, and then no guest is made. A line that cannot be bought any more has available false and is left out of the subtotal. maxQuantity is the low-stock count of a low variant and 10 otherwise.")
            .Produces<CartView>();

        api.MapPost("/cart/items", async (AddToCart body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .NoStore()
            .StartsGuests()
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("addToCart")
            .WithTags("Storefront")
            .WithSummary("Adds pieces of a variant to the bag, checked against current stock")
            .WithDescription("409 OUT_OF_STOCK when the line's new total cannot be filled, with no stock count; 409 CART_LIMIT_QUANTITY over 10 pieces in the line and CART_LIMIT_LINES over 30 lines; 404 PRODUCT_NOT_FOUND for a hidden product or an unknown variant. A refusal leaves the bag as it was.")
            .Produces<AddedToCart>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        api.MapPatch("/cart/items/{variantId:int}", async (
                    int variantId, UpdateCartLineBody body,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new UpdateCartLine(variantId, body.Quantity, context.Language()), token)).ToHttpResult())
            .NoStore()
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("updateCartLine")
            .WithTags("Storefront")
            .WithSummary("Sets a line's total, checked against current stock, and answers with the bag")
            .WithDescription("404 CART_LINE_NOT_FOUND when the bag has no such line and PRODUCT_NOT_FOUND when its product is hidden now; 409 OUT_OF_STOCK, with no stock count, or CART_LIMIT_QUANTITY over 10 pieces. A refusal leaves the line as it was.")
            .Produces<CartView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        api.MapDelete("/cart/items/{variantId:int}", async (
                    int variantId,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new RemoveCartLine(variantId, context.Language()), token)).ToHttpResult())
            .NoStore()
            .WithName("removeCartLine")
            .WithTags("Storefront")
            .WithSummary("Takes a line out of the bag and answers with the bag; one that is not there is fine")
            .Produces<CartView>()
            .ProducesProblem(StatusCodes.Status400BadRequest);
    }
}
