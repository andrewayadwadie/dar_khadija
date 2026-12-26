using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Reviews.Admin;
using DarKhadija.Domain.Reviews;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>The inbox of what shoppers think (013, US2). Nobody here edits or deletes what a shopper wrote.</summary>
internal sealed class ReviewsEndpoints : IEndpointGroup
{
    /// <summary>A whole page fits into one decision (SC-002).</summary>
    private const int DefaultPageSize = 50;

    public void Map(IEndpointRouteBuilder api)
    {
        var reviews = api.MapAdminGroup("/reviews").WithTags("Reviews").RequirePermission(Permissions.ReviewsRead);

        reviews.MapGet("/", async (
                IDispatcher dispatcher, CancellationToken token,
                ReviewStatus? status = null, int? stars = null, int? productId = null, int? customerId = null,
                bool withComment = true, int page = 1, int pageSize = DefaultPageSize) =>
                (await dispatcher.QueryAsync(
                    new ListReviewsForAdmins(status, stars, productId, customerId, withComment, page, pageSize), token)).ToHttpResult())
            .WithName("listReviewsForAdmins")
            .WithSummary("Reviews newest first, by status, stars and product; stars without a comment only when asked for")
            .Produces<PagedList<AdminReviewView>>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        reviews.MapGet("/counts", async (IDispatcher dispatcher, CancellationToken token, bool withComment = true) =>
                (await dispatcher.QueryAsync(new CountReviews(withComment), token)).ToHttpResult())
            .WithName("countReviews")
            .WithSummary("How many reviews each status has, with the same withComment as the list")
            .Produces<ReviewCounts>();

        reviews.MapGet("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetReviewForAdmins(id), token)).ToHttpResult())
            .WithName("getReviewForAdmins")
            .WithSummary("One review as it is now, for a decision that was refused because it changed")
            .Produces<AdminReviewView>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        reviews.MapPost("/status", async (SetReviewStatus body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .RequirePermission(Permissions.ReviewsWrite)
            .WithName("setReviewStatus")
            .WithSummary("Approves, declines or sends back 1 to 100 reviews")
            .WithDescription("Each review is decided on its own. One that no longer fits is left as it is and named in skipped: REVIEW_CHANGED when its version is an old one, REVIEW_NOT_FOUND when she deleted it, REVIEW_HAS_NO_COMMENT when stars alone are to wait for a decision.")
            .Produces<ReviewStatusResult>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        reviews.MapPut("/{id:int}/featured", async (int id, FeatureReviewBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .RequirePermission(Permissions.ReviewsWrite)
            .WithName("featureReview")
            .WithSummary("Puts an approved comment first on the home page or takes it back (409 REVIEW_NOT_APPROVED, CONCURRENCY_CONFLICT)")
            .Produces<AdminReviewView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        reviews.MapPut("/{id:int}/note", async (int id, SaveReviewNoteBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .RequirePermission(Permissions.ReviewsWrite)
            .WithName("saveReviewNote")
            .WithSummary("Saves a note of the staff on a review; empty takes it away (409 CONCURRENCY_CONFLICT)")
            .Produces<AdminReviewView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
    }
}
