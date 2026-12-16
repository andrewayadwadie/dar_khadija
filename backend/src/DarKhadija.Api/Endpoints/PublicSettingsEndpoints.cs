using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints;

internal sealed class PublicSettingsEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api) => api
        .MapGet("/settings/public", async (
                [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
            (await dispatcher.QueryAsync(new GetPublicSettings(context.Language()), token)).ToHttpResult())
        .WithName("getPublicSettings")
        .WithTags("Settings")
        .WithSummary("Contact details and social links for every page, in one language")
        .Produces<PublicSettings>();
}
