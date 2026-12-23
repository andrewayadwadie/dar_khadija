namespace DarKhadija.Api.Auth;

/// <summary>What every session cookie has in common.</summary>
internal static class SessionCookies
{
    public static CookieOptions Options(HttpContext context, string path, DateTime? expires) => new()
    {
        Path = path,
        Expires = expires,
        HttpOnly = true,
        SameSite = SameSiteMode.Lax,

        // Safari refuses secure cookies on http://localhost.
        Secure = !context.RequestServices.GetRequiredService<IHostEnvironment>().IsDevelopment(),
    };
}
