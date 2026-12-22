using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Categories;
using DarKhadija.Application.Storefront.Products;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <summary>The body of validate-add: the chosen variant and the bag line's total after the add.</summary>
public sealed record ValidateAddBody(int VariantId, int LineQuantity);

internal sealed class CatalogEndpoints : IEndpointGroup
{
    private const int MaxBodyBytes = 1024;

    public void Map(IEndpointRouteBuilder api)
    {
        api.MapGet("/categories", async (
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListCategoryTree(context.Language()), token)).ToHttpResult())
            .WithName("listPublicCategories")
            .WithTags("Storefront")
            .WithSummary("Visible categories and subcategories in dashboard order")
            .Produces<IReadOnlyList<PublicCategory>>();

        api.MapGet("/categories/{slug}", async (
                    string slug,
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCategoryPage(context.Language(), slug), token)).ToHttpResult())
            .WithName("getPublicCategory")
            .WithTags("Storefront")
            .WithSummary("A visible category's page, or the current slug when this one is old (404 CATEGORY_NOT_FOUND)")
            .Produces<CategoryPageAnswer>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);

        api.MapGet("/products", async (
                    [FromQuery, Description("A category slug. Lists it and its children. Give this or collection.")] string? category,
                    [FromQuery, Description("new or best-sellers. Give this or category.")] string? collection,
                    [FromQuery, Description("recommended (default), newest, price_asc, price_desc, best_selling or top_rated.")] string? sort,
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    [FromQuery, Description("Only products with a choice in stock.")] bool? inStock,
                    [FromQuery, Description("Only products with an old price.")] bool? onSale,
                    [FromQuery, Description("Only products still marked New.")] bool? isNew,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token,
                    int page = 1, [Description("From 1 to 48 products.")] int pageSize = 24) =>
                (await dispatcher.QueryAsync(
                    new ListProducts(context.Language(), category, collection, sort, page, pageSize, inStock, onSale, isNew),
                    token)).ToHttpResult())
            .WithName("listPublicProducts")
            .WithTags("Storefront")
            .WithSummary("One page of a category, new arrivals or best sellers; sold-out products last")
            .Produces<PagedList<ProductCardView>>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);

        api.MapGet("/products/by-slug/{slug}", async (
                    string slug,
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetProductDetail(context.Language(), slug), token)).ToHttpResult())
            .WithName("getPublicProduct")
            .WithTags("Storefront")
            .WithSummary("A visible product's page, or the current slug when this one is old (404 PRODUCT_NOT_FOUND)")
            .WithDescription("Resolves every slug, including best-sellers and cards, which the literal routes keep as lists.")
            .Produces<ProductDetailAnswer>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);

        api.MapGet("/products/{id:int}/variants/availability", async (
                    int id,
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetVariantAvailability(context.Language(), id), token)).ToHttpResult())
            .WithName("getVariantAvailability")
            .WithTags("Storefront")
            .WithSummary("Available options and variants for a visible product")
            .Produces<VariantAvailabilityView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);

        api.MapPost("/products/{id:int}/variants/validate-add", async (
                    int id, ValidateAddBody body, HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                {
                    context.Response.Headers.CacheControl = "no-store";
                    return (await dispatcher.QueryAsync(
                        new ValidateProductAdd(id, body.VariantId, body.LineQuantity), token)).ToHttpResult();
                })
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("validateProductAdd")
            .WithTags("Storefront")
            .WithSummary("Approves a bag line's total for a variant against current stock, before the browser saves it")
            .WithDescription("lineQuantity is the line's total after the add. 204 approves it. 409 OUT_OF_STOCK refuses it with no stock count; 404 PRODUCT_NOT_FOUND when the product is hidden. Never cached.")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        api.MapGet("/products/best-sellers", async (
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token,
                    int page = 1, [Description("From 1 to 48 products.")] int pageSize = 24) =>
                (await dispatcher.QueryAsync(new ListBestSellers(context.Language(), page, pageSize), token)).ToHttpResult())
            .WithName("listBestSellers")
            .WithTags("Storefront")
            .WithSummary("Visible best sellers across all categories in dashboard order")
            .Produces<PagedList<ProductCardView>>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        api.MapGet("/products/cards", async (
                    [FromQuery, Description("1 to 12 product ids, separated by commas, in the order to show.")] string? ids,
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetProductCards(context.Language(), ids), token)).ToHttpResult())
            .WithName("listProductCards")
            .WithTags("Storefront")
            .WithSummary("Cards of the asked products in the asked order; unknown and hidden ones are left out")
            .Produces<IReadOnlyList<ProductCardView>>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        api.MapGet("/products/{slug}/similar", async (
                    string slug,
                    [FromQuery, Description("ar or en. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token,
                    [Description("At least 1; more than 12 gives 12.")] int take = 12) =>
                (await dispatcher.QueryAsync(new GetSimilarProducts(context.Language(), slug, take), token)).ToHttpResult())
            .WithName("listSimilarProducts")
            .WithTags("Storefront")
            .WithSummary("Up to 12 visible products sharing the category or a tag, in stock first (404 PRODUCT_NOT_FOUND)")
            .WithDescription("Ranked by stock, shared tags, same category, best seller, newest, then id. Never the product itself.")
            .Produces<IReadOnlyList<ProductCardView>>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);
    }
}
