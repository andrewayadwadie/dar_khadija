using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Home;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

internal sealed class HomeEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        api.MapGet("/home", async (
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetHome(context.Language()), token)).ToHttpResult())
            .WithName("getHome")
            .WithTags("Storefront")
            .WithSummary("Visible home sections in dashboard order, in one language")
            .Produces<HomeView>();
    }
}
