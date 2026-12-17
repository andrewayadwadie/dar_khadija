using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Settings;
using DarKhadija.Application.Settings.Contact;
using DarKhadija.Application.Settings.Governorates;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>Managers may look at the settings; only Owners change them.</summary>
internal sealed class SettingsEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        MapSettings(api.MapAdminGroup("/settings").WithTags("Settings").RequirePermission(Permissions.SettingsRead));
        MapPhones(api.MapAdminGroup("/phones").WithTags("Settings").RequirePermission(Permissions.SettingsRead));
        MapSocialLinks(api.MapAdminGroup("/social-links").WithTags("Settings").RequirePermission(Permissions.SettingsRead));
        MapGovernorates(api.MapAdminGroup("/governorates").WithTags("Settings").RequirePermission(Permissions.SettingsRead));
    }

    private static void MapSettings(RouteGroupBuilder settings)
    {
        settings.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetAdminSettings(), token)).ToHttpResult())
            .WithName("getSettings")
            .WithSummary("Every store setting, in both languages")
            .Produces<AdminSettings>();

        settings.MapPut("/contact", async (UpdateContact body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .RequirePermission(Permissions.SettingsWrite)
            .WithName("updateContactSettings")
            .WithSummary("Replaces the whole contact tab with its phone numbers and social links, or nothing")
            .Produces<AdminSettings>();

        settings.MapPut("/shipping", async (UpdateShipping body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .RequirePermission(Permissions.SettingsWrite)
            .WithName("updateShippingSettings")
            .WithSummary("Replaces both thresholds and every governorate, in order, or nothing")
            .Produces<AdminSettings>();

        settings.MapPut("/announcement", async (UpdateAnnouncement body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .RequirePermission(Permissions.SettingsWrite)
            .WithName("updateAnnouncementSettings")
            .WithSummary("Replaces the announcement bar: texts, link, on or off, and its dates")
            .Produces<AdminSettings>();

        settings.MapPut("/seo", async (UpdateSeo body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .RequirePermission(Permissions.SettingsWrite)
            .WithName("updateSeoSettings")
            .WithSummary("Replaces the title, description and picture that pages without their own use")
            .Produces<AdminSettings>();
    }

    private static void MapPhones(RouteGroupBuilder phones)
    {
        phones.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListPhones(), token)).ToHttpResult())
            .WithName("listPhones")
            .WithSummary("Every phone number, in order")
            .Produces<IReadOnlyList<PhoneView>>();
    }

    private static void MapSocialLinks(RouteGroupBuilder links)
    {
        links.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListSocialLinks(), token)).ToHttpResult())
            .WithName("listSocialLinks")
            .WithSummary("Every social link, in order, with the inactive ones")
            .Produces<IReadOnlyList<SocialLinkView>>();
    }

    private static void MapGovernorates(RouteGroupBuilder governorates)
    {
        governorates.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListGovernorates(), token)).ToHttpResult())
            .WithName("listGovernorates")
            .WithSummary("All 27 governorates, in order, with the inactive ones")
            .Produces<IReadOnlyList<GovernorateView>>();
    }
}
