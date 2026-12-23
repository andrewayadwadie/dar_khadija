using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using Microsoft.AspNetCore.Authentication;

namespace DarKhadija.Api.Shopping;

/// <summary>
/// Finds out who is shopping (010). A browser that should be signed in but has no valid session is told so: were she
/// taken for a guest, what she adds would end up in a stray guest bag.
/// </summary>
internal sealed class CustomerOrGuestFilter : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var http = context.HttpContext;
        var session = await http.AuthenticateAsync(CustomerTokens.Audience);
        if (session.Succeeded)
        {
            http.User = session.Principal;
        }
        else if (http.Request.Cookies.ContainsKey(CustomerCookies.Marker))
        {
            return Result.Failure<Unit>(CustomerErrors.SessionEnded).ToHttpResult();
        }

        return await next(context);
    }
}
