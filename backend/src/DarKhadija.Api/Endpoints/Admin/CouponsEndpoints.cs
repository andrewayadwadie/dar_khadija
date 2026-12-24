using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Promotions.Admin;
using DarKhadija.Domain.Common;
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
                string? q = null, CouponStatus? status = null, CouponType? type = null, CouponSort sort = CouponSort.Newest,
                int page = 1, int pageSize = DefaultPageSize) =>
                (await dispatcher.QueryAsync(new ListCoupons(q, status, type, sort, page, pageSize), token)).ToHttpResult())
            .WithName("listCoupons")
            .WithSummary("Coupons with what they did, by name, code, status and type; archived ones only when asked for")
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
            .WithSummary("Adds a coupon with one code, or a batch with codePrefix and codesCount (400 with the fields, 409 COUPON_CODE_TAKEN)")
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

        coupons.MapPut("/{id:int}", async (int id, UpdateCoupon body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body with { Id = id }, token)).ToHttpResult())
            .RequirePermission(Permissions.CouponsWrite)
            .WithName("updateCoupon")
            .WithSummary("Replaces a coupon for future orders (409 COUPON_LOCKED for another code or type of a used one, "
                + "COUPON_LIMIT_BELOW_USES, COUPON_CODE_TAKEN, COUPON_ARCHIVED, CONCURRENCY_CONFLICT)")
            .Produces<CouponView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        coupons.MapPatch("/{id:int}/active", async (int id, SetCouponActiveBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CouponsWrite)
            .WithName("setCouponActive")
            .WithSummary("Stops a coupon at once or lets it work again (409 COUPON_ARCHIVED, CONCURRENCY_CONFLICT)")
            .Produces<CouponView>()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        coupons.MapDelete("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new DeleteCoupon(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CouponsWrite)
            .WithName("deleteCoupon")
            .WithSummary("Deletes a coupon that no order has, and archives any other for good (409 COUPON_ARCHIVED)")
            .Produces<DeletedCoupon>()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        MapReport(coupons);
        MapCodes(coupons);
    }

    private static void MapReport(RouteGroupBuilder coupons)
    {
        coupons.MapGet("/{id:int}/report", async (
                int id, IDispatcher dispatcher, CancellationToken token, DateOnly? from = null, DateOnly? to = null) =>
                (await dispatcher.QueryAsync(new GetCouponReport(id, from, to), token)).ToHttpResult())
            .WithName("getCouponReport")
            .WithSummary("What a coupon did, and its uses per day: of the last 30 days, or from and to, at most 92 days")
            .Produces<CouponReport>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);

        coupons.MapGet("/{id:int}/uses", async (
                int id, IDispatcher dispatcher, CancellationToken token, int page = 1, int pageSize = DefaultPageSize) =>
                (await dispatcher.QueryAsync(new ListCouponUses(id, page, pageSize), token)).ToHttpResult())
            .WithName("listCouponUses")
            .WithSummary("The orders that have a coupon, newest first, also cancelled ones")
            .Produces<PagedList<CouponUseRow>>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        coupons.MapPost("/{id:int}/uses/export", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                File(await dispatcher.SendAsync(new ExportCouponUses(id), token), "dar-khadija-coupon-uses.csv"))
            .WithName("exportCouponUses")
            .WithSummary("The same orders, up to 10,000, as UTF-8 CSV without phones (409 EXPORT_TOO_LARGE)")
            .WithDescription("A POST, because it leaves an audit entry.")
            .Produces<string>(contentType: "text/csv")
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
    }

    private static void MapCodes(RouteGroupBuilder coupons)
    {
        coupons.MapGet("/{id:int}/codes", async (
                int id, IDispatcher dispatcher, CancellationToken token, int page = 1, int pageSize = DefaultPageSize) =>
                (await dispatcher.QueryAsync(new ListCouponCodes(id, page, pageSize), token)).ToHttpResult())
            .WithName("listCouponCodes")
            .WithSummary("The codes of a batch, each with the order that used it (404 for a coupon with one code)")
            .Produces<PagedList<CouponCodeRow>>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        coupons.MapPost("/{id:int}/codes/export", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                File(await dispatcher.SendAsync(new ExportCouponCodes(id), token), "dar-khadija-coupon-codes.csv"))
            .WithName("exportCouponCodes")
            .WithSummary("All codes of a batch as UTF-8 CSV (404 for a coupon with one code)")
            .WithDescription("A POST, because it leaves an audit entry.")
            .Produces<string>(contentType: "text/csv")
            .ProducesProblem(StatusCodes.Status404NotFound);
    }

    private static IResult File(Result<byte[]> csv, string name) =>
        csv.IsSuccess ? Results.File(csv.Value, "text/csv; charset=utf-8", name) : csv.ToHttpResult();
}
