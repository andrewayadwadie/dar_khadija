using DarKhadija.Api.Middleware;

namespace DarKhadija.Api.Shopping;

internal static class ShoppingEndpointExtensions
{
    /// <summary>These answers are about one shopper, so nothing between her and the API may keep them.</summary>
    public static RouteHandlerBuilder NoStore(this RouteHandlerBuilder endpoint) => endpoint.AddEndpointFilter((context, next) =>
    {
        context.HttpContext.Response.Headers.CacheControl = "no-store";
        return next(context);
    });

    /// <summary>A write that may start a guest.</summary>
    public static RouteHandlerBuilder StartsGuests(this RouteHandlerBuilder endpoint) => endpoint
        .AddEndpointFilter<GuestWriteFilter>()
        .Produces<Problem>(StatusCodes.Status429TooManyRequests, "application/problem+json");
}
