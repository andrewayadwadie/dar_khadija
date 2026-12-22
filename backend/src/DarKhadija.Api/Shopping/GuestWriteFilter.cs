using System.Globalization;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;

namespace DarKhadija.Api.Shopping;

/// <summary>On the writes that can start a guest: one address starts a limited number of them (009, FR-012).</summary>
internal sealed class GuestWriteFilter(INewGuestLimit limit, IShopper shopper) : IEndpointFilter
{
    private static readonly Error RateLimited = new("RATE_LIMITED", "Too many new guests.", ErrorType.RateLimited);

    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var http = context.HttpContext;
        if (await limit.AttemptAsync(ShopperAddress.Of(http), shopper.Current, http.RequestAborted) is not { } wait)
        {
            return await next(context);
        }

        http.Response.Headers.RetryAfter = Math.Max(1, (int)Math.Ceiling(wait.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
        return Result.Failure<Unit>(RateLimited).ToHttpResult();
    }
}
