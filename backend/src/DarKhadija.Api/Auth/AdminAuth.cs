using System.Globalization;
using System.Security.Claims;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Admins.Auth;
using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace DarKhadija.Api.Auth;

/// <summary>Who may call the admin endpoints. Issuing and reading tokens belongs to Infrastructure.</summary>
internal static class AdminAuth
{
    public const string CorsPolicy = "admin";

    public static IServiceCollection AddAdminAuth(this IServiceCollection services)
    {
        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentAdmin, RequestAdmin>();
        services.AddAuthorization();
        services.AddAuthentication(AdminTokens.Audience).AddJwtBearer(AdminTokens.Audience, options =>
            options.Events = new JwtBearerEvents { OnTokenValidated = CheckSessionAsync });
        return services;
    }

    /// <summary>A group under /api/v1/admin. It needs a signed-in admin unless an endpoint allows anonymous calls.</summary>
    public static RouteGroupBuilder MapAdminGroup(this IEndpointRouteBuilder api, string path)
    {
        var group = api.MapGroup("/admin" + path).RequireAuthorization().RequireCors(CorsPolicy);
        group.AddEndpointFilter((context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "no-store";
            return next(context);
        });
        return group;
    }

    public static TBuilder RequirePermission<TBuilder>(this TBuilder endpoint, string permission)
        where TBuilder : IEndpointConventionBuilder =>
        endpoint.RequireAuthorization(policy => policy.RequireClaim(Permissions.ClaimType, permission));

    /// <summary>Allowed with any one of <paramref name="permissions"/>.</summary>
    public static TBuilder RequireAnyPermission<TBuilder>(this TBuilder endpoint, params string[] permissions)
        where TBuilder : IEndpointConventionBuilder =>
        endpoint.RequireAuthorization(policy => policy.RequireClaim(Permissions.ClaimType, permissions));

    /// <summary>The signature is valid; now the session and the role are read from the database.</summary>
    private static async Task CheckSessionAsync(TokenValidatedContext context)
    {
        var admin = context.Principal!;
        if (admin.AdminId() is not { } id || admin.SessionId() is not { } sessionId)
        {
            context.Fail("The token names no admin or session.");
            return;
        }

        var sessions = context.HttpContext.RequestServices.GetRequiredService<SessionCheck>();
        if (await sessions.FindRoleAsync(id, sessionId, context.HttpContext.RequestAborted) is not { } role)
        {
            context.Fail("The session has ended.");
            return;
        }

        admin.AddIdentity(new ClaimsIdentity(
            Permissions.Of(role).Select(permission => new Claim(Permissions.ClaimType, permission))));
    }

    private static int? AdminId(this ClaimsPrincipal user) =>
        int.TryParse(user.FindFirstValue(AdminTokens.AdminIdClaim), CultureInfo.InvariantCulture, out var id) ? id : null;

    private static Guid? SessionId(this ClaimsPrincipal user) =>
        Guid.TryParse(user.FindFirstValue(AdminTokens.SessionIdClaim), out var id) ? id : null;

    /// <summary>Reads the request each time, because it is also used before the token has been checked.</summary>
    private sealed class RequestAdmin(IHttpContextAccessor accessor) : ICurrentAdmin
    {
        public int? Id => accessor.HttpContext?.User.AdminId();

        public Guid? SessionId => accessor.HttpContext?.User.SessionId();

        public string? Ip => accessor.HttpContext?.Connection.RemoteIpAddress switch
        {
            null => null,
            { IsIPv4MappedToIPv6: true } address => address.MapToIPv4().ToString(),
            var address => address.ToString(),
        };

        public string? UserAgent => accessor.HttpContext?.Request.Headers.UserAgent.ToString() is { Length: > 0 } agent
            ? agent
            : null;
    }
}
