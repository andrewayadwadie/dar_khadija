using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;

namespace DarKhadija.Api.Shopping;

/// <summary>Knows a guest by the cookie set when she first saved something (009, FR-001).</summary>
internal sealed class GuestCookie(IHttpContextAccessor accessor, IHostEnvironment environment) : IGuestCookie
{
    public const string Name = "guest_id";

    private static readonly TimeSpan Lifetime = TimeSpan.FromDays(30);

    public ShopperId? Current => ShopperId.ParseGuest(accessor.HttpContext?.Request.Cookies[Name]);

    public void Keep(ShopperId shopper) =>
        accessor.HttpContext?.Response.Cookies.Append(Name, shopper.Value, Options(Lifetime));

    public void Clear() => accessor.HttpContext?.Response.Cookies.Delete(Name, Options());

    private CookieOptions Options(TimeSpan? maxAge = null) => new()
    {
        // No domain: her browser calls /api/v1 on the storefront's own address.
        Path = "/api/v1",
        MaxAge = maxAge,
        HttpOnly = true,
        SameSite = SameSiteMode.Lax,

        // Safari refuses secure cookies on http://localhost.
        Secure = !environment.IsDevelopment(),
    };
}
