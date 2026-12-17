using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Application.Settings.ContentPages;
using DarKhadija.Application.Settings.Governorates;
using DarKhadija.Application.Settings.HomeSections;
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

        api.MapGet("/governorates", async (
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListPublicGovernorates(context.Language()), token)).ToHttpResult())
            .WithName("listPublicGovernorates")
            .WithTags("Settings")
            .WithSummary("The governorates shoppers can choose, in order, with their shipping fee and delivery days")
            .Produces<IReadOnlyList<PublicGovernorate>>();

        api.MapGet("/home-sections", async (
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListPublicHomeSections(context.Language()), token)).ToHttpResult())
            .WithName("listPublicHomeSections")
            .WithTags("Settings")
            .WithSummary("The shown home sections, in order, with their titles and settings in one language")
            .Produces<IReadOnlyList<PublicHomeSection>>();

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
