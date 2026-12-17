using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Settings.ContentPages;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>The about page and the policies. Managers may read them, drafts too; only Owners write.</summary>
internal sealed class ContentPagesEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var pages = api.MapAdminGroup("/pages").WithTags("Pages").RequirePermission(Permissions.SettingsRead);

        pages.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListPages(), token)).ToHttpResult())
            .WithName("listPages")
            .WithSummary("The five pages, published or not")
            .Produces<IReadOnlyList<PageSummary>>();

        pages.MapGet("/{key}", async (string key, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetPage(key), token)).ToHttpResult())
            .WithName("getPage")
            .WithSummary("The draft of one page, in both languages")
            .Produces<PageDetails>();

        pages.MapPut("/{key}/draft", async (string key, SavePageDraftRequest body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(key), token)).ToHttpResult())
            .RequirePermission(Permissions.SettingsWrite)
            .WithName("savePageDraft")
            .WithSummary("Replaces the draft, which may be incomplete; shoppers see no difference")
            .Produces<PageDetails>();

        pages.MapPost("/{key}/publish", async (string key, PublishPageRequest body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new PublishPage(key, body.Version), token)).ToHttpResult())
            .RequirePermission(Permissions.SettingsWrite)
            .WithName("publishPage")
            .WithSummary("Shows the saved draft to shoppers; it needs title and text in both languages")
            .Produces<PageDetails>();
    }
}

internal sealed record SavePageDraftRequest(
    string? TitleAr, string? TitleEn, string? BodyHtmlAr, string? BodyHtmlEn, string? BodyJsonAr, string? BodyJsonEn,
    string? HeroImageUrl, string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn,
    string Version)
{
    public SavePageDraft ToCommand(string key) => new(
        key, TitleAr, TitleEn, BodyHtmlAr, BodyHtmlEn, BodyJsonAr, BodyJsonEn,
        HeroImageUrl, SeoTitleAr, SeoTitleEn, SeoDescriptionAr, SeoDescriptionEn, Version);
}

internal sealed record PublishPageRequest(string Version);
