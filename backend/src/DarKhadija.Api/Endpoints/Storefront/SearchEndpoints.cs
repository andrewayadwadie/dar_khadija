using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Application.Storefront.Search;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

internal sealed class SearchEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        api.MapGet("/search/suggest", async (
                    [FromQuery, Description("What she typed. Fewer than 2 letters or digits counts as no text.")] string? q,
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new SuggestSearch(context.Language(), q), token)).ToHttpResult())
            .RequireRateLimiting(SearchRateLimit.Read)
            .WithName("suggestSearch")
            .WithTags("Storefront")
            .WithSummary("Up to 6 products and 3 categories for a text being typed; without a text or a result, the first main categories")
            .Produces<SearchSuggestions>()
            .ProducesProblem(StatusCodes.Status429TooManyRequests);

        api.MapGet("/search/facets", async (
                    [AsParameters] ProductFilterParameters filter,
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetProductFacets(context.Language(), filter.ToFilter()), token)).ToHttpResult())
            .RequireRateLimiting(SearchRateLimit.Read)
            .WithName("getProductFacets")
            .WithTags("Storefront")
            .WithSummary("The filters of a listing with how many products each would leave")
            .WithDescription("Takes the scope and filters of listPublicProducts. A group's counts use every filter except its own; options with no products are left out unless chosen.")
            .Produces<ProductFacets>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);
    }
}
