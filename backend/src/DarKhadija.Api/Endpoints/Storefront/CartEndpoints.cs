using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Api.Shopping;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Promotions.Storefront;
using DarKhadija.Application.Storefront.Shopping;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <param name="Quantity">The line's new total.</param>
/// <param name="UnitPrice">The price the bag showed. Only compared: when it is still the current one, PRICE_CHANGED ends.</param>
public sealed record UpdateCartLineBody(int Quantity, decimal? UnitPrice = null);

/// <param name="Code">As she typed it: small letters, spaces and Arabic digits are fine.</param>
public sealed record ApplyCouponBody(string? Code);

internal sealed class CartEndpoints : IEndpointGroup
{
    private const int MaxBodyBytes = 1024;

    /// <summary>A full bag of lines.</summary>
    private const int MaxSeenBytes = 4096;

    private const string LanguageHelp = "ar or en. Without it, Accept-Language decides.";

    public void Map(IEndpointRouteBuilder api)
    {
        api.MapGet("/cart", async (
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCart(context.Language()), token)).ToHttpResult())
            .ForShopper()
            .WithName("getCart")
            .WithTags("Storefront")
            .WithSummary("The bag at current prices and stock, newest line first")
            .WithDescription("Empty without a guest cookie, and then no guest is made. A line that cannot be bought any more has available false and is left out of the subtotal. maxQuantity is the low-stock count of a low variant and 10 otherwise. warnings say what changed since she was last shown the line, with the earlier price or quantity; reading never ends them, POST /cart/seen does. coupon is the code she applied, judged at this moment: APPLIED, or WAITING with the problem and without a discount, until it fits again or she takes it off.")
            .Produces<CartView>();

        api.MapPost("/cart/items", async (AddToCart body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .ForShopper()
            .StartsGuests()
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("addToCart")
            .WithTags("Storefront")
            .WithSummary("Adds pieces of a variant to the bag, checked against current stock")
            .WithDescription("409 OUT_OF_STOCK when the line's new total cannot be filled, with no stock count; 409 CART_LIMIT_QUANTITY over 10 pieces in the line and CART_LIMIT_LINES over 30 lines; 404 PRODUCT_NOT_FOUND for a hidden product or an unknown variant. A refusal leaves the bag as it was. With atLeast the line gets at least that many pieces instead of that many more, for \"Buy now\"; one that has them stays as it is.")
            .Produces<AddedToCart>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        api.MapPatch("/cart/items/{variantId:int}", async (
                    int variantId, UpdateCartLineBody body,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new UpdateCartLine(variantId, body.Quantity, body.UnitPrice, context.Language()), token)).ToHttpResult())
            .ForShopper()
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("updateCartLine")
            .WithTags("Storefront")
            .WithSummary("Sets a line's total, checked against current stock, and answers with the bag")
            .WithDescription("404 CART_LINE_NOT_FOUND when the bag has no such line and PRODUCT_NOT_FOUND when its product is hidden now; 409 OUT_OF_STOCK, with no stock count, or CART_LIMIT_QUANTITY over 10 pieces. A refusal leaves the line as it was. A change ends the line's own warnings, except that of a price she was not shown.")
            .Produces<CartView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        api.MapDelete("/cart/items/{variantId:int}", async (
                    int variantId,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new RemoveCartLine(variantId, context.Language()), token)).ToHttpResult())
            .ForShopper()
            .WithName("removeCartLine")
            .WithTags("Storefront")
            .WithSummary("Takes a line out of the bag and answers with the bag; one that is not there is fine")
            .Produces<CartView>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        api.MapPost("/cart/coupon", async (
                    ApplyCouponBody body,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new ApplyCoupon(body.Code, context.Language()), token)).ToHttpResult())
            .ForShopper()
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("applyCoupon")
            .WithTags("Storefront")
            .WithSummary("Puts a coupon code in the bag when it gives something now, and answers with the bag")
            .WithDescription("It replaces an older code. Otherwise 409 with the reason, and the bag stays as it was: CART_EMPTY, whatever the code, COUPON_INVALID, COUPON_NOT_STARTED, COUPON_EXPIRED, COUPON_USED_UP, COUPON_NOT_APPLICABLE, COUPON_MIN_SUBTOTAL and COUPON_MIN_ITEMS with the remaining pounds or pieces, COUPON_DELIVERY_FREE, COUPON_NOT_FOR_YOU, COUPON_FIRST_ORDER_ONLY and COUPON_CUSTOMER_LIMIT. 429 RATE_LIMITED after 10 answers COUPON_INVALID in 10 minutes. For a guest the rules about the customer wait until she signs in, and checkedAtCheckout says so.")
            .Produces<CartView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);

        api.MapDelete("/cart/coupon", async (
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new RemoveCoupon(context.Language()), token)).ToHttpResult())
            .ForShopper()
            .WithName("removeCoupon")
            .WithTags("Storefront")
            .WithSummary("Takes the coupon code out of the bag and answers with the bag; without one it is fine too")
            .Produces<CartView>();

        api.MapPost("/cart/seen", async (MarkCartSeen body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .ForShopper()
            .WithMetadata(new RequestSizeLimitAttribute(MaxSeenBytes))
            .WithName("markCartSeen")
            .WithTags("Storefront")
            .WithSummary("Ends the price and quantity warnings of the lines she was shown")
            .WithDescription("Send what the bag showed when she closes it. A line whose price or stock has changed again keeps its warnings, and OUT_OF_STOCK and UNAVAILABLE stay. The prices are only compared, never saved or charged. 204 also without a guest cookie, and then no guest is made.")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest);
    }
}
