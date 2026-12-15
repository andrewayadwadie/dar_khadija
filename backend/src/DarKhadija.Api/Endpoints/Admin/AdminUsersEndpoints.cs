using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Admins.Users;
using DarKhadija.Domain.Admins;

namespace DarKhadija.Api.Endpoints.Admin;

internal sealed class AdminUsersEndpoints : IEndpointGroup
{
    private const int DefaultPageSize = 24;

    public void Map(IEndpointRouteBuilder api)
    {
        var users = api.MapAdminGroup("/users").WithTags("Admins").RequirePermission(Permissions.AdminsManage);

        users.MapGet("", async (IDispatcher dispatcher, CancellationToken token, int page = 1, int pageSize = DefaultPageSize) =>
                (await dispatcher.QueryAsync(new ListAdmins(page, pageSize), token)).ToHttpResult())
            .WithName("listAdmins")
            .WithSummary("Admins, active ones first")
            .Produces<PagedList<AdminDetails>>();

        users.MapPost("", async (CreateAdmin body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .WithName("createAdmin")
            .WithSummary("New admin with a temporary password")
            .Produces<AdminDetails>();

        users.MapGet("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetAdmin(id), token)).ToHttpResult())
            .WithName("getAdmin")
            .WithSummary("One admin")
            .Produces<AdminDetails>();

        users.MapPut("/{id:int}", async (int id, UpdateAdminRequest body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new UpdateAdmin(id, body.FullName, body.Role), token)).ToHttpResult())
            .WithName("updateAdmin")
            .WithSummary("Changes name and role")
            .Produces<AdminDetails>();

        users.MapPatch("/{id:int}/active", async (int id, SetAdminActiveRequest body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new SetAdminActive(id, body.IsActive), token)).ToHttpResult())
            .WithName("setAdminActive")
            .WithSummary("Activates or deactivates; deactivating ends her sessions")
            .Produces<AdminDetails>();

        users.MapPost("/{id:int}/reset-password", async (int id, ResetAdminPasswordRequest body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new ResetAdminPassword(id, body.TemporaryPassword), token)).ToHttpResult())
            .WithName("resetAdminPassword")
            .WithSummary("Sets a temporary password and ends her sessions")
            .Produces(StatusCodes.Status204NoContent);

        users.MapDelete("/{id:int}/2fa", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new ResetAdminTwoFactor(id), token)).ToHttpResult())
            .WithName("resetAdminTwoFactor")
            .WithSummary("Turns off another admin's two-factor sign-in and ends her sessions")
            .Produces(StatusCodes.Status204NoContent);
    }
}

internal sealed record UpdateAdminRequest(string FullName, AdminRole Role);

internal sealed record SetAdminActiveRequest(bool IsActive);

internal sealed record ResetAdminPasswordRequest(string TemporaryPassword);
