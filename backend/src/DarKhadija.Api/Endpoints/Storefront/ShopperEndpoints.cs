using DarKhadija.Api.Middleware;
using DarKhadija.Api.Shopping;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Shopping;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

internal sealed class ShopperEndpoints : IEndpointGroup
{
    private const int MaxImportBytes = 16 * 1024;

    public void Map(IEndpointRouteBuilder api)
    {
        api.MapGet("/shopper", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetShopperState(), token)).ToHttpResult())
            .ForShopper()
            .WithName("getShopper")
            .WithTags("Storefront")
            .WithSummary("The favourites and bag quantities behind the hearts and the header counts, newest first")
            .WithDescription("Empty without a guest cookie, and then no guest is made. With one, it is kept for another 30 days. Hidden products are left out of the favourites.")
            .Produces<ShopperState>();

        api.MapPost("/shopper/import", async (ImportLists body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .ForShopper()
            .StartsGuests()
            .WithMetadata(new RequestSizeLimitAttribute(MaxImportBytes))
            .WithName("importShopperLists")
            .WithTags("Storefront")
            .WithSummary("Copies the lists an older version of the shop kept in the browser")
            .WithDescription("Favourites oldest first, as the browser kept them. The larger of two quantities wins, so sending it again changes nothing. Lines are capped by stock and the limits; unknown, hidden and sold-out ones are dropped without a message.")
            .Produces<ShopperState>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .Produces<Problem>(StatusCodes.Status413PayloadTooLarge, "application/problem+json");
    }
}
