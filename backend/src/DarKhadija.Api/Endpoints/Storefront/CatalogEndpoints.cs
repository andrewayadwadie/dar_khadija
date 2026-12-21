using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Categories;
using DarKhadija.Application.Storefront.Products;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

internal sealed class CatalogEndpoints : IEndpointGroup
{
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
    }
}
