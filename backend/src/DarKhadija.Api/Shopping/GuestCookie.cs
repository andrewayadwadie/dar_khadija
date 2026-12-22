using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;

namespace DarKhadija.Api.Shopping;

/// <summary>Knows a guest by the cookie set when she first saved something (009, FR-001).</summary>
internal sealed class GuestCookie(IHttpContextAccessor accessor, IHostEnvironment environment) : IShopper
{
    public const string Name = "guest_id";

    private static readonly TimeSpan Lifetime = TimeSpan.FromDays(30);

    public ShopperId? Current => ShopperId.ParseGuest(accessor.HttpContext?.Request.Cookies[Name]);

    public void Keep(ShopperId shopper) => accessor.HttpContext?.Response.Cookies.Append(Name, shopper.Value, new CookieOptions
    {
        // No domain: her browser calls /api/v1 on the storefront's own address.
        Path = "/api/v1",
        MaxAge = Lifetime,
        HttpOnly = true,
        SameSite = SameSiteMode.Lax,

        // Safari refuses secure cookies on http://localhost.
        Secure = !environment.IsDevelopment(),
    });
}
