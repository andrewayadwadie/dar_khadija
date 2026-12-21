using System.Globalization;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Newsletter;
using DarKhadija.Domain.Common;

namespace DarKhadija.Api.Endpoints.Storefront;

internal sealed class NewsletterEndpoints : IEndpointGroup
{
    private static readonly Error RateLimited = new(
        "RATE_LIMITED", "Too many newsletter attempts.", ErrorType.RateLimited);

    public void Map(IEndpointRouteBuilder api)
    {
        api.MapPost("/newsletter", async (JoinNewsletter body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .AddEndpointFilter(LimitByAddressAsync)
            .WithName("joinNewsletter")
            .WithTags("Storefront")
            .WithSummary("Opt into WhatsApp news with an Egyptian mobile number")
            .Produces(StatusCodes.Status204NoContent)
            .Produces<Problem>(StatusCodes.Status429TooManyRequests, "application/problem+json");
    }

    private static async ValueTask<object?> LimitByAddressAsync(EndpointFilterInvocationContext invocation, EndpointFilterDelegate next)
    {
        var http = invocation.HttpContext;
        var limiter = http.RequestServices.GetRequiredService<INewsletterRateLimit>();
        var address = http.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        if (await limiter.AttemptAsync(address, http.RequestAborted) is not { } wait)
        {
            return await next(invocation);
        }

        http.Response.Headers.RetryAfter = Math.Max(1, (int)Math.Ceiling(wait.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
        return Result.Failure<Unit>(RateLimited).ToHttpResult();
    }
}
