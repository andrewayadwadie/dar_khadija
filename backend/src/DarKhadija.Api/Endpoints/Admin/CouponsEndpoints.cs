using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Promotions.Admin;
using DarKhadija.Domain.Promotions;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>Coupons (012). The orders staff see a coupon only on the orders that have it.</summary>
internal sealed class CouponsEndpoints : IEndpointGroup
{
    private const int DefaultPageSize = 24;

    public void Map(IEndpointRouteBuilder api)
    {
        var coupons = api.MapAdminGroup("/coupons").WithTags("Coupons").RequirePermission(Permissions.CouponsRead);

        coupons.MapGet("/", async (
                IDispatcher dispatcher, CancellationToken token,
                string? q = null, CouponStatus? status = null, int page = 1, int pageSize = DefaultPageSize) =>
                (await dispatcher.QueryAsync(new ListCoupons(q, status, page, pageSize), token)).ToHttpResult())
            .WithName("listCoupons")
            .WithSummary("Coupons newest first, by name, code and status; archived ones only when asked for")
            .Produces<PagedList<CouponRow>>();

        coupons.MapPost("/", async (CreateCoupon body, IDispatcher dispatcher, CancellationToken token) =>
                {
                    var created = await dispatcher.SendAsync(body, token);
                    return created.IsSuccess
                        ? Results.Json(created.Value, statusCode: StatusCodes.Status201Created)
                        : created.ToHttpResult();
                })
            .RequirePermission(Permissions.CouponsWrite)
            .WithName("createCoupon")
            .WithSummary("Adds a coupon with one code (400 with the fields, 409 COUPON_CODE_TAKEN)")
            .Produces<CouponView>(StatusCodes.Status201Created)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict);

        coupons.MapGet("/new-code", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new NewCouponCode(), token)).ToHttpResult())
            .WithName("newCouponCode")
            .WithSummary("A readable code that no coupon has yet; it is not reserved")
            .Produces<FreeCouponCode>();

        coupons.MapGet("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCoupon(id), token)).ToHttpResult())
            .WithName("getCoupon")
            .WithSummary("One coupon with its status now, and the names of what it was limited to")
            .Produces<CouponView>()
            .ProducesProblem(StatusCodes.Status404NotFound);
    }
}
