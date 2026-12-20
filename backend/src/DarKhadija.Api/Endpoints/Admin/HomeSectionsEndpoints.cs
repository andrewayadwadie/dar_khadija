using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Settings.HomeSections;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>Managers may look at the home sections; only Owners change them.</summary>
internal sealed class HomeSectionsEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var sections = api.MapAdminGroup("/home-sections").WithTags("Settings").RequirePermission(Permissions.SettingsRead);

        sections.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetHomeSections(), token)).ToHttpResult())
            .WithName("getHomeSections")
            .WithSummary("All eight home sections, in order, in both languages, and who saved them last")
            .Produces<HomeSectionsSettings>();

        sections.MapPut("", async (UpdateHomeSections body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .RequirePermission(Permissions.SettingsWrite)
            .WithName("updateHomeSections")
            .WithSummary("Replaces every home section, in order, with its row version, or nothing")
            .Produces<HomeSectionsSettings>();
    }
}
