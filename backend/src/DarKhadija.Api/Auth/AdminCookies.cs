using DarKhadija.Application.Admins;

namespace DarKhadija.Api.Auth;

internal static class AdminCookies
{
    public const string Refresh = "dk_admin_refresh";

    /// <summary>
    /// Holds no secret. The refresh cookie is sent only to the sign-in endpoints, so this one tells the
    /// dashboard's own server whether to show the sign-in page.
    /// </summary>
    public const string Marker = "dk_admin_session";

    private const string RefreshPath = "/api/v1/admin/auth";

    public static void SetSession(this HttpContext context, Session session)
    {
        context.Response.Cookies.Append(
            Refresh, session.RefreshToken, RefreshOptions(context, session.RefreshExpiresAt));
        context.Response.Cookies.Append(Marker, "1", MarkerOptions(context, session.RefreshExpiresAt));
    }

    public static void ClearSession(this HttpContext context)
    {
        context.Response.Cookies.Delete(Refresh, RefreshOptions(context, null));
        context.Response.Cookies.Delete(Marker, MarkerOptions(context, null));
    }

    private static CookieOptions RefreshOptions(HttpContext context, DateTime? expires) =>
        Options(context, RefreshPath, expires);

    private static CookieOptions MarkerOptions(HttpContext context, DateTime? expires)
    {
        var options = Options(context, "/", expires);

        // In production the API and the dashboard are two subdomains of this domain.
        options.Domain = context.RequestServices.GetRequiredService<IConfiguration>()["Auth:CookieDomain"];
        return options;
    }

    private static CookieOptions Options(HttpContext context, string path, DateTime? expires) => new()
    {
        Path = path,
        Expires = expires,
        HttpOnly = true,
        SameSite = SameSiteMode.Lax,

        // Safari refuses secure cookies on http://localhost.
        Secure = !context.RequestServices.GetRequiredService<IHostEnvironment>().IsDevelopment(),
    };
}
