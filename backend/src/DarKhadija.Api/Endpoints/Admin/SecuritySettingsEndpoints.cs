using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Admins.Security;

namespace DarKhadija.Api.Endpoints.Admin;

internal sealed class SecuritySettingsEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var settings = api.MapAdminGroup("/security-settings").WithTags("Admins").RequirePermission(Permissions.AdminsManage);

        settings.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetSecuritySettings(), token)).ToHttpResult())
            .WithName("getSecuritySettings")
            .WithSummary("Whether every admin needs two-factor sign-in")
            .Produces<SecuritySettingsView>();

        settings.MapPut("", async (UpdateSecuritySettings body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .WithName("updateSecuritySettings")
            .WithSummary("Requires two-factor sign-in for every admin, or stops requiring it")
            .Produces<SecuritySettingsView>();
    }
}
