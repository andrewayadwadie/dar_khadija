using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Seo;

namespace DarKhadija.Api.Endpoints.Storefront;

internal sealed class SeoEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var sitemap = api.MapGroup("/seo/sitemap").WithTags("Storefront");
        sitemap.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetSitemap(), token)).ToHttpResult())
            .WithName("getSitemap")
            .WithSummary("Visible categories, published pages and the number of product sitemap parts")
            .Produces<Sitemap>();

        sitemap.MapGet("/products", async (IDispatcher dispatcher, CancellationToken token, int page = 1) =>
                (await dispatcher.QueryAsync(new GetSitemapProducts(page), token)).ToHttpResult())
            .WithName("getSitemapProducts")
            .WithSummary("Visible products in ID order, 10,000 per page starting at page 1")
            .Produces<IReadOnlyList<SitemapItem>>()
            .ProducesProblem(StatusCodes.Status400BadRequest);
    }
}
