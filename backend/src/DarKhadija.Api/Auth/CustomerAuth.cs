using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace DarKhadija.Api.Auth;

/// <summary>Who counts as a signed-in customer. The scheme is never the default one, which is the admins'.</summary>
internal static class CustomerAuth
{
    public static IServiceCollection AddCustomerAuth(this IServiceCollection services)
    {
        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentCustomer, RequestCustomer>();
        services.AddAuthentication().AddJwtBearer(CustomerTokens.Audience, options => options.Events = new JwtBearerEvents
        {
            OnMessageReceived = ReadCookie,
            OnTokenValidated = CheckSessionAsync,
            OnChallenge = ExplainAsync,
        });
        return services;
    }

    /// <summary>A group for signed-in customers only. An admin's token does not open it.</summary>
    public static RouteGroupBuilder MapCustomerGroup(this IEndpointRouteBuilder api, string path)
    {
        var group = api.MapGroup(path).RequireAuthorization(policy => policy
            .AddAuthenticationSchemes(CustomerTokens.Audience)
            .RequireAuthenticatedUser());
        group.AddEndpointFilter((context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "no-store";
            return next(context);
        });
        return group.ProducesProblem(StatusCodes.Status401Unauthorized);
    }

    /// <summary>Only the cookie counts, never an Authorization header.</summary>
    private static Task ReadCookie(MessageReceivedContext context)
    {
        if (context.Request.Cookies[CustomerCookies.Access] is { Length: > 0 } token)
        {
            context.Token = token;
        }
        else
        {
            context.NoResult();
        }

        return Task.CompletedTask;
    }

    /// <summary>The signature is valid; now the session is read from the database.</summary>
    private static async Task CheckSessionAsync(TokenValidatedContext context)
    {
        var user = context.Principal!;
        var sessions = context.HttpContext.RequestServices.GetRequiredService<CustomerSessionCheck>();
        if (user.UserIdFor(CustomerTokens.Audience) is not { } id
            || user.SessionIdFor(CustomerTokens.Audience) is not { } sessionId
            || !await sessions.MayContinueAsync(id, sessionId, context.HttpContext.RequestAborted))
        {
            context.Fail("The session has ended.");
        }
    }

    /// <summary>SESSION_ENDED tells the storefront to renew the session once and try again.</summary>
    private static Task ExplainAsync(JwtBearerChallengeContext context)
    {
        context.HandleResponse();
        context.Response.Headers.CacheControl = "no-store";
        Result<Unit> refusal = CustomerErrors.SessionEnded;
        return refusal.ToHttpResult().ExecuteAsync(context.HttpContext);
    }

    /// <summary>Reads the request each time, because it is also used before the token has been checked.</summary>
    private sealed class RequestCustomer(IHttpContextAccessor accessor) : ICurrentCustomer
    {
        public int? Id => accessor.HttpContext?.User.UserIdFor(CustomerTokens.Audience);

        public Guid? SessionId => accessor.HttpContext?.User.SessionIdFor(CustomerTokens.Audience);

        public string? Ip => accessor.HttpContext is { } context ? ShopperAddress.Of(context) : null;

        public string? UserAgent => accessor.HttpContext?.Request.Headers.UserAgent.ToString() is { Length: > 0 } agent
            ? agent
            : null;
    }
}
