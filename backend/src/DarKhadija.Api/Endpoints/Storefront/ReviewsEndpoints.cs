using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Api.Shopping;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Reviews.Storefront;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <summary>What a shopper thinks of a product (013). She has one review of each, so its address needs no id.</summary>
internal sealed class ReviewsEndpoints : IEndpointGroup
{
    /// <summary>1,000 characters, even when each of them is written as an escape.</summary>
    private const int MaxBodyBytes = 16 * 1024;

    private const string LanguageHelp = "ar or en, for a guest's name. Without it, Accept-Language decides.";

    public void Map(IEndpointRouteBuilder api)
    {
        api.MapGet("/products/{productId:int}/my-review", async (
                    int productId,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetMyReview(productId, context.Language()), token)).ToHttpResult())
            .ForShopper()
            .WithName("getMyReview")
            .WithTags("Storefront")
            .WithSummary("The shopper's own review of a product, and how she would sign one")
            .WithDescription("review is null before she sent one, also for a product that does not exist. Reading never makes a guest.")
            .Produces<MyReviewState>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        api.MapPut("/products/{productId:int}/my-review", async (
                    int productId, SendReviewBody body,
                    [FromQuery, Description(LanguageHelp)] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(productId, context.Language()), token)).ToHttpResult())
            .ForShopper()
            .StartsGuests()
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("sendMyReview")
            .WithTags("Storefront")
            .WithSummary("Rates a product, or replaces what she sent before")
            .WithDescription("The stars count at once; a new or changed comment waits for an admin. 400 REVIEW_COMMENT_HAS_LINK for a web or email address, 404 PRODUCT_NOT_FOUND for a hidden product, 429 RATE_LIMITED with Retry-After. A refusal changes nothing.")
            .Produces<SentReview>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .Produces<Problem>(StatusCodes.Status413PayloadTooLarge, "application/problem+json");

        api.MapDelete("/products/{productId:int}/my-review", async (int productId, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new DeleteMyReview(productId), token)).ToHttpResult())
            .ForShopper()
            .WithName("deleteMyReview")
            .WithTags("Storefront")
            .WithSummary("Deletes the shopper's own review with its stars; without one it is fine too")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest);
    }
}
