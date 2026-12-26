using System.Security.Claims;
using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Catalog.Images;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Application.Catalog.Variants;
using DarKhadija.Domain.Catalog;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>
/// Products with their variant matrix and pictures (FR-004 to FR-012). Everyone with catalogue access may read
/// them, without the cost price unless she may change the catalogue; Managers and Owners change them.
/// </summary>
internal sealed class ProductsEndpoints : IEndpointGroup
{
    private const int DefaultPageSize = 24;

    internal sealed record ProductSearchBody(string Q, int Page = 1, int PageSize = DefaultPageSize);

    /// <summary>Ten pictures of 10 MB each, and the form around them.</summary>
    private const long MaxUploadBytes = (UploadProductImages.MaxFiles * UploadProductImages.MaxBytes) + (1024 * 1024);

    public void Map(IEndpointRouteBuilder api)
    {
        var products = api.MapAdminGroup("/products").WithTags("Catalog").RequirePermission(Permissions.CatalogRead);

        products.MapGet("/", async (
                IDispatcher dispatcher, CancellationToken token,
                string? q = null, int? categoryId = null, ProductStatus? status = null, bool? isBestSeller = null,
                ProductStockFilter? stock = null, ProductSort sort = ProductSort.Newest, int page = 1, int pageSize = DefaultPageSize) =>
                (await dispatcher.QueryAsync(new ListProducts(q, categoryId, status, isBestSeller, stock, sort, page, pageSize), token)).ToHttpResult())
            .WithName("listProducts")
            .WithSummary("The product list: search in Arabic however it is written or by SKU, filters, sorting and pages")
            .Produces<PagedList<ProductListItem>>();

        products.MapPost("/search", async (ProductSearchBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(
                    new ListProducts(body.Q, null, null, null, null, ProductSort.Newest, body.Page, body.PageSize), token)).ToHttpResult())
            .WithName("searchAdminProducts")
            .WithSummary("The product list for the dashboard search, with names and phones kept out of the address")
            .Produces<PagedList<ProductListItem>>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        products.MapPost("/{id:int}/duplicate", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new DuplicateProduct(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("duplicateProduct")
            .WithSummary("A draft copy last in the same category, with a new slug, copied pictures and new variants without stock")
            .Produces<ProductView>();

        products.MapPost("/bulk", async (BulkProductsBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("bulkUpdateProducts")
            .WithSummary("Activates, deactivates, moves or sets best seller on each product on its own; lists the ones skipped and why")
            .Produces<BulkProductsResult>();

        products.MapPost("/", async (ProductBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCreate(), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("createProduct")
            .WithSummary("Adds a draft at the end of its category; the slug is made from the English name when empty")
            .Produces<ProductView>();

        products.MapGet("/{id:int}", async (int id, ClaimsPrincipal user, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(
                    new GetProduct(id, user.HasClaim(Permissions.ClaimType, Permissions.CatalogWrite)), token)).ToHttpResult())
            .WithName("getProduct")
            .WithSummary("One product with its variants and pictures; the cost price only for admins who may change the catalogue")
            .Produces<ProductView>();

        products.MapPut("/{id:int}", async (int id, ProductBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToUpdate(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("updateProduct")
            .WithSummary("Replaces a product's fields; 409 CONCURRENCY_CONFLICT when someone changed it since rowVersion")
            .Produces<ProductView>();

        products.MapDelete("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new DeleteProduct(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("deleteProduct")
            .WithSummary("Marks a product deleted")
            .Produces(StatusCodes.Status204NoContent);

        products.MapPost("/{id:int}/publish", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new PublishProduct(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("publishProduct")
            .WithSummary("Shows a product to shoppers; PRODUCT_NOT_PUBLISHABLE lists what is missing")
            .Produces<ProductView>();

        products.MapPost("/{id:int}/archive", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new ArchiveProduct(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("archiveProduct")
            .WithSummary("Hides a product from shoppers")
            .Produces<ProductView>();

        products.MapPut("/{id:int}/variants", async (int id, SaveVariantsBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("saveProductVariants")
            .WithSummary("Replaces the colour and size matrix with its stock; 409 CONCURRENCY_CONFLICT when the product changed")
            .Produces<ProductView>();

        products.MapPost("/{id:int}/images", async (int id, IFormFileCollection files, IDispatcher dispatcher, CancellationToken token) =>
            {
                var streams = files.Select(file => (File: file, Stream: file.OpenReadStream())).ToList();
                try
                {
                    var command = new UploadProductImages(id, [.. streams.Select(item => new ImageFile(item.Stream, item.File.Length))]);
                    return (await dispatcher.SendAsync(command, token)).ToHttpResult();
                }
                finally
                {
                    foreach (var (_, stream) in streams)
                    {
                        await stream.DisposeAsync();
                    }
                }
            })
            .RequirePermission(Permissions.CatalogWrite)
            .DisableAntiforgery() // The bearer token is not sent by itself, as a cookie would be.
            .WithMetadata(new RequestSizeLimitAttribute(MaxUploadBytes))
            .WithName("uploadProductImages")
            .WithSummary("Adds up to 10 JPEG, PNG or WebP pictures of at most 10 MB each, stored as WebP; IMAGE_INVALID otherwise")
            .Produces<ProductView>();

        products.MapPut("/{id:int}/images/order", async (int id, ReorderImagesBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("reorderProductImages")
            .WithSummary("Puts every picture in this order, the cover first; 409 ORDER_OUT_OF_DATE or CONCURRENCY_CONFLICT")
            .Produces<ProductView>();

        products.MapPatch("/{id:int}/images/{imageId:int}", async (int id, int imageId, DescribeImageBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(id, imageId), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("describeProductImage")
            .WithSummary("Saves a picture's alt text and the colour it shows")
            .Produces<ProductView>();

        products.MapDelete("/{id:int}/images/{imageId:int}", async (int id, int imageId, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new DeleteProductImage(id, imageId), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("deleteProductImage")
            .WithSummary("Takes a picture off; its files are deleted in the background")
            .Produces<ProductView>();
    }
}
