using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Application.Settings.ContentPages;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints;

internal sealed class PublicSettingsEndpoints : IEndpointGroup
{
    private const string LanguageHelp = "ar or en. Without it, Accept-Language decides.";

    public void Map(IEndpointRouteBuilder api)
    {
        api.MapGet("/settings/public", async (
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetPublicSettings(context.Language()), token)).ToHttpResult())
            .WithName("getPublicSettings")
            .WithTags("Settings")
            .WithSummary("What every page of the storefront needs, in one language")
            .Produces<PublicSettings>();

        api.MapGet("/pages/{key}", async (
                    [Description("about, returns, delivery, privacy or terms")] string key,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetPublicPage(key, context.Language()), token)).ToHttpResult())
            .WithName("getPublicPage")
            .WithTags("Pages")
            .WithSummary("The published about page or a policy, in one language; 404 if it was never published")
            .Produces<PublicPage>();
    }
}
