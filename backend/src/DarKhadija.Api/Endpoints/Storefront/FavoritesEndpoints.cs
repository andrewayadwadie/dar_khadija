using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Api.Shopping;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Application.Storefront.Shopping;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

internal sealed class FavoritesEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        api.MapGet("/favorites", async (
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token,
                    int page = 1, [Description("From 1 to 48 products.")] int pageSize = 24) =>
                (await dispatcher.QueryAsync(new ListFavorites(context.Language(), page, pageSize), token)).ToHttpResult())
            .ForShopper()
            .WithName("listFavorites")
            .WithTags("Storefront")
            .WithSummary("One page of the shopper's visible favourites, newest first")
            .WithDescription("Cards show current prices and availability. Empty without a guest cookie.")
            .Produces<PagedList<ProductCardView>>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status503ServiceUnavailable);

        api.MapPut("/favorites/{productId:int}", async (int productId, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new SaveFavorite(productId), token)).ToHttpResult())
            .ForShopper()
            .StartsGuests()
            .WithName("saveFavorite")
            .WithTags("Storefront")
            .WithSummary("Saves a product to the favourites; one already saved keeps its place")
            .WithDescription("404 PRODUCT_NOT_FOUND for a hidden product; 409 FAVORITES_LIMIT over 200.")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        api.MapDelete("/favorites/{productId:int}", async (int productId, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new RemoveFavorite(productId), token)).ToHttpResult())
            .ForShopper()
            .WithName("removeFavorite")
            .WithTags("Storefront")
            .WithSummary("Removes a product from the favourites; one that is not there is fine")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest);
    }
}
