using DarKhadija.Application.Customers.Auth;

namespace DarKhadija.Api.Auth;

/// <summary>
/// A customer's session (010). No domain: her browser calls /api/v1 on the storefront's own address. SameSite=Lax
/// together with JSON-only bodies keeps other sites from writing in her name.
/// </summary>
internal static class CustomerCookies
{
    public const string Access = "dk_access";

    public const string Refresh = "dk_refresh";

    /// <summary>
    /// Holds no secret. It outlives the access token, so it tells the storefront's proxy.ts and this API that she
    /// should be signed in.
    /// </summary>
    public const string Marker = "dk_session";

    private static readonly (string Name, string Path)[] All =
        [(Access, "/api/v1"), (Refresh, "/api/v1/auth"), (Marker, "/")];

    /// <summary>All three live as long as the refresh token. The API checks the time inside the access token itself.</summary>
    public static void SetCustomerSession(this HttpContext context, CustomerSession session)
    {
        foreach (var (name, path) in All)
        {
            var value = name switch
            {
                Access => session.AccessToken,
                Refresh => session.RefreshToken,
                _ => "1",
            };
            context.Response.Cookies.Append(name, value, SessionCookies.Options(context, path, session.EndsAt));
        }
    }

    /// <summary>
    /// Only when the request brought one. Lax keeps the cookies out of a form that another site sends here, but her
    /// browser would still obey the answer, and that site could sign her out.
    /// </summary>
    public static void ClearCustomerSession(this HttpContext context)
    {
        if (!All.Any(cookie => context.Request.Cookies.ContainsKey(cookie.Name)))
        {
            return;
        }

        foreach (var (name, path) in All)
        {
            context.Response.Cookies.Delete(name, SessionCookies.Options(context, path, null));
        }
    }
}
