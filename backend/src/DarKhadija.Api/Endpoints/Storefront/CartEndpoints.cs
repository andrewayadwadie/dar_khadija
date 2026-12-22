using DarKhadija.Api.Middleware;
using DarKhadija.Api.Shopping;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Shopping;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

internal sealed class CartEndpoints : IEndpointGroup
{
    private const int MaxBodyBytes = 1024;

    public void Map(IEndpointRouteBuilder api)
    {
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
    }
}
