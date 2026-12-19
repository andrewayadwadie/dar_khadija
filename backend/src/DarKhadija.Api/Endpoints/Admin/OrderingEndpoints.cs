using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Catalog.Ordering;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>
/// The order of products inside a category and of the best sellers (FR-014, FR-015). Lists are returned whole,
/// because they are dragged whole (plan.md, Complexity Tracking).
/// </summary>
internal sealed class OrderingEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var admin = api.MapAdminGroup("").WithTags("Catalog").RequirePermission(Permissions.CatalogRead);

        admin.MapGet("/categories/{id:int}/products/order", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCategoryProductOrder(id), token)).ToHttpResult())
            .WithName("getCategoryProductOrder")
            .WithSummary("Every product of the category in its order, drafts and archived ones included")
            .Produces<IReadOnlyList<OrderedProduct>>();

        admin.MapPut("/categories/{id:int}/products/order", async (int id, ProductOrderBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new ReorderCategoryProducts(id, body.Ids), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("reorderCategoryProducts")
            .WithSummary("Puts every product of the category in this order, or none (409 ORDER_OUT_OF_DATE)")
            .Produces<IReadOnlyList<OrderedProduct>>();

        admin.MapGet("/best-sellers/order", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetBestSellerOrder(), token)).ToHttpResult())
            .WithName("getBestSellerOrder")
            .WithSummary("Every best seller, from any category, in their own order")
            .Produces<IReadOnlyList<OrderedProduct>>();

        admin.MapPut("/best-sellers/order", async (ProductOrderBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new ReorderBestSellers(body.Ids), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("reorderBestSellers")
            .WithSummary("Puts every best seller in this order, or none (409 ORDER_OUT_OF_DATE)")
            .Produces<IReadOnlyList<OrderedProduct>>();

        admin.MapPatch("/products/{id:int}/best-seller", async (int id, BestSellerBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new SetBestSeller(id, body.IsBestSeller), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("setBestSeller")
            .WithSummary("Flags the product as a best seller, last in their list, or takes it out")
            .Produces<OrderedProduct>();
    }
}
