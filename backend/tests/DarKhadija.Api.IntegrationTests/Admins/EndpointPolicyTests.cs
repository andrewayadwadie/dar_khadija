using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;

namespace DarKhadija.Api.IntegrationTests.Admins;

/// <summary>SC-002: who may call what. A new admin route fails here until it has a row.</summary>
public sealed class EndpointPolicyTests(Backing backing)
{
    private static readonly AdminRole?[] Everybody = [null, AdminRole.OrdersStaff, AdminRole.Manager, AdminRole.Owner];
    private static readonly AdminRole?[] SignedIn = [AdminRole.OrdersStaff, AdminRole.Manager, AdminRole.Owner];
    private static readonly AdminRole?[] ManagerUp = [AdminRole.Manager, AdminRole.Owner];
    private static readonly AdminRole?[] OwnerOnly = [AdminRole.Owner];

    private static readonly Dictionary<string, AdminRole?[]> Allowed = new()
    {
        ["POST /auth/login"] = Everybody,
        ["POST /auth/2fa"] = Everybody,
        ["POST /auth/password/first"] = Everybody,
        ["POST /auth/refresh"] = Everybody,
        ["POST /auth/logout"] = Everybody,
        ["POST /auth/2fa/setup"] = Everybody, // Asks for a session or an open sign-in step itself.
        ["POST /auth/2fa/confirm"] = Everybody,
        ["POST /auth/logout-all"] = SignedIn,
        ["GET /auth/sessions"] = SignedIn, // Only her own.
        ["DELETE /auth/sessions/{id:guid}"] = SignedIn,
        ["GET /auth/me"] = SignedIn,
        ["PUT /auth/me"] = SignedIn,
        ["PUT /auth/password"] = SignedIn,
        ["POST /auth/2fa/disable"] = SignedIn,
        ["POST /auth/2fa/recovery-codes"] = SignedIn,
        ["GET /users"] = OwnerOnly,
        ["POST /users"] = OwnerOnly,
        ["GET /users/{id:int}"] = OwnerOnly,
        ["PUT /users/{id:int}"] = OwnerOnly,
        ["PATCH /users/{id:int}/active"] = OwnerOnly,
        ["POST /users/{id:int}/reset-password"] = OwnerOnly,
        ["DELETE /users/{id:int}/2fa"] = OwnerOnly,
        ["GET /security-settings"] = OwnerOnly,
        ["PUT /security-settings"] = OwnerOnly,
        ["GET /audit-log"] = OwnerOnly,
        ["GET /settings"] = ManagerUp,
        ["PUT /settings/contact"] = OwnerOnly,
        ["PUT /settings/shipping"] = OwnerOnly,
        ["PUT /settings/announcement"] = OwnerOnly,
        ["PUT /settings/seo"] = OwnerOnly,
        ["GET /pages"] = ManagerUp,
        ["GET /pages/{key}"] = ManagerUp,
        ["PUT /pages/{key}/draft"] = OwnerOnly,
        ["POST /pages/{key}/publish"] = OwnerOnly,
        ["GET /phones"] = ManagerUp,
        ["GET /governorates"] = ManagerUp,
        ["GET /home-sections"] = ManagerUp,
        ["PUT /home-sections"] = OwnerOnly,
        ["GET /social-links"] = ManagerUp,
        ["POST /uploads/images"] = ManagerUp, // Settings (Owner) or catalogue (Manager up) pictures.
        ["GET /lookups/{kind}"] = SignedIn,
        ["POST /lookups/{kind}"] = ManagerUp,
        ["PUT /lookups/{kind}/order"] = ManagerUp,
        ["PUT /lookups/{kind}/{id:int}"] = ManagerUp,
        ["DELETE /lookups/{kind}/{id:int}"] = ManagerUp,
        ["GET /size-guides"] = SignedIn,
        ["GET /size-guides/find"] = SignedIn,
        ["POST /size-guides"] = ManagerUp,
        ["GET /size-guides/{id:int}"] = SignedIn,
        ["PUT /size-guides/{id:int}"] = ManagerUp,
        ["DELETE /size-guides/{id:int}"] = ManagerUp,
        ["POST /variants/{id:int}/stock-adjust"] = ManagerUp,
        ["GET /variants/{id:int}/stock-history"] = SignedIn,
        ["GET /stock/low"] = SignedIn,
        ["GET /categories"] = SignedIn,
        ["POST /categories"] = ManagerUp,
        ["PUT /categories/order"] = ManagerUp,
        ["GET /categories/{id:int}"] = SignedIn,
        ["PUT /categories/{id:int}"] = ManagerUp,
        ["DELETE /categories/{id:int}"] = ManagerUp,
        ["GET /products"] = SignedIn,
        ["POST /products/search"] = SignedIn,
        ["POST /products"] = ManagerUp,
        ["POST /products/bulk"] = ManagerUp,
        ["POST /products/{id:int}/duplicate"] = ManagerUp,
        ["GET /products/{id:int}"] = SignedIn,
        ["PUT /products/{id:int}"] = ManagerUp,
        ["DELETE /products/{id:int}"] = ManagerUp,
        ["POST /products/{id:int}/publish"] = ManagerUp,
        ["POST /products/{id:int}/archive"] = ManagerUp,
        ["PUT /products/{id:int}/variants"] = ManagerUp,
        ["POST /products/{id:int}/images"] = ManagerUp,
        ["PUT /products/{id:int}/images/order"] = ManagerUp,
        ["PATCH /products/{id:int}/images/{imageId:int}"] = ManagerUp,
        ["DELETE /products/{id:int}/images/{imageId:int}"] = ManagerUp,
        ["GET /categories/{id:int}/products/order"] = SignedIn,
        ["PUT /categories/{id:int}/products/order"] = ManagerUp,
        ["GET /best-sellers/order"] = SignedIn,
        ["PUT /best-sellers/order"] = ManagerUp,
        ["PATCH /products/{id:int}/best-seller"] = ManagerUp,
        ["GET /insights/search"] = SignedIn,
        ["GET /popular-searches"] = SignedIn,
        ["PUT /popular-searches"] = ManagerUp,
        ["GET /search-synonyms"] = SignedIn,
        ["POST /search-synonyms"] = ManagerUp,
        ["PUT /search-synonyms/{id:int}"] = ManagerUp,
        ["DELETE /search-synonyms/{id:int}"] = ManagerUp,
        ["POST /orders/search"] = SignedIn, // Everyone in the dashboard works with orders (011).
        ["GET /orders/counts"] = SignedIn,
        ["GET /orders/governorates"] = SignedIn,
        ["GET /orders/{id:int}"] = SignedIn,
        ["GET /orders/{id:int}/delivery-quote"] = SignedIn,
        ["PATCH /orders/{id:int}/status"] = SignedIn,
        ["POST /orders/{id:int}/returns"] = SignedIn,
        ["PUT /orders/{id:int}/delivery"] = SignedIn,
        ["PUT /orders/{id:int}/note"] = SignedIn,
        ["POST /orders/{id:int}/notifications/{type}/resend"] = SignedIn,
        ["GET /orders/{id:int}/print"] = SignedIn,
        ["POST /orders/export"] = SignedIn,
        ["GET /coupons"] = ManagerUp,
        ["POST /coupons"] = ManagerUp,
        ["GET /coupons/new-code"] = ManagerUp,
        ["GET /coupons/{id:int}"] = ManagerUp,
        ["PUT /coupons/{id:int}"] = ManagerUp,
        ["PATCH /coupons/{id:int}/active"] = ManagerUp,
        ["DELETE /coupons/{id:int}"] = ManagerUp,
        ["GET /coupons/{id:int}/report"] = ManagerUp,
        ["GET /coupons/{id:int}/uses"] = ManagerUp,
        ["POST /coupons/{id:int}/uses/export"] = ManagerUp,
        ["GET /coupons/{id:int}/codes"] = ManagerUp,
        ["POST /coupons/{id:int}/codes/export"] = ManagerUp,
        ["GET /reviews"] = ManagerUp,
        ["GET /reviews/counts"] = ManagerUp,
        ["GET /reviews/{id:int}"] = ManagerUp,
        ["POST /reviews/status"] = ManagerUp,
        ["PUT /reviews/{id:int}/featured"] = ManagerUp,
        ["PUT /reviews/{id:int}/note"] = ManagerUp,
        ["POST /messages/search"] = SignedIn, // Everyone in the dashboard answers shoppers (014).
        ["GET /messages/counts"] = SignedIn,
        ["GET /messages/{id:int}"] = SignedIn,
        ["POST /messages/{id:int}/read"] = SignedIn,
        ["POST /messages/{id:int}/take"] = SignedIn,
        ["PUT /messages/{id:int}/status"] = SignedIn,
        ["PUT /messages/{id:int}/note"] = SignedIn,
        ["GET /overview/orders"] = SignedIn, // Order staff see no more of a period than this (015).
        ["GET /overview/sales"] = ManagerUp,
        ["GET /overview/top"] = ManagerUp,
        ["GET /reports/sales"] = ManagerUp,
        ["GET /reports/categories"] = ManagerUp,
        ["GET /reports/products"] = ManagerUp,
        ["GET /reports/governorates"] = ManagerUp,
        ["GET /reports/coupons"] = ManagerUp,
        ["GET /reports/cancellations"] = ManagerUp,
        ["POST /reports/export"] = ManagerUp,
        ["POST /customers/search"] = SignedIn,
        ["GET /customers/{id:int}"] = SignedIn, // Only what an order needs; the rest is for the Owner and Managers (015).
        ["GET /customers/{id:int}/details"] = ManagerUp,
        ["GET /customers/{id:int}/coupons"] = ManagerUp,
        ["POST /customers/list"] = ManagerUp,
        ["POST /customers/{id:int}/block"] = ManagerUp,
        ["POST /customers/{id:int}/unblock"] = ManagerUp,
        ["POST /customers/export"] = OwnerOnly,
    };

    [Fact]
    public async Task Every_admin_route_lets_in_exactly_the_right_roles()
    {
        // About three sign-ins per route, all from one address: far more than the real limit allows.
        await using var api = await AdminApi.StartAsync(backing, settings: new() { ["Auth:AttemptsPerMinute"] = "10000" });
        foreach (var role in SignedIn)
        {
            await api.AddAdminAsync(EmailOf(role), role!.Value);
        }

        Assert.Equal(Allowed.Keys.Order(StringComparer.Ordinal), AdminRoutes.Of(api));

        var wrong = new List<string>();
        foreach (var (route, allowed) in Allowed)
        {
            foreach (var role in Everybody)
            {
                // A new session each time, because some of these calls end it.
                var browser = role is null ? api.NewBrowser() : await api.SignInAsync(EmailOf(role));
                var (method, path) = route.Split(' ') is [var left, var right] ? (left, right) : throw new FormatException(route);

                // Without a body: refused before anything runs, or let in and answered with a 400.
                var answer = await browser.SendAsync(
                    new HttpMethod(method), path
                        .Replace("{id:int}", "999", StringComparison.Ordinal).Replace("{id:guid}", $"{Guid.Empty}", StringComparison.Ordinal)
                        .Replace("{imageId:int}", "999", StringComparison.Ordinal).Replace("{key}", "about", StringComparison.Ordinal)
                        .Replace("{kind}", "colors", StringComparison.Ordinal));

                var expected = allowed.Contains(role) ? null : role is null ? "UNAUTHORIZED" : "FORBIDDEN";
                var refusal = answer.Code is "UNAUTHORIZED" or "FORBIDDEN" ? answer.Code : null;
                if (refusal != expected || (int)answer.Status >= 500)
                {
                    wrong.Add($"{route} as {role?.ToString() ?? "nobody"}: {(int)answer.Status} {answer.Code}");
                }
            }
        }

        Assert.Empty(wrong);
    }

    private static string EmailOf(AdminRole? role) => $"{role}@example.com".ToUpperInvariant();
}
