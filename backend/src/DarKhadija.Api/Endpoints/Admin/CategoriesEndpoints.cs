using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Catalog.Categories;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>
/// The category tree (FR-001, FR-002). Everyone with catalogue access may read it; Managers and Owners change
/// it. The tree is returned whole (plan.md, Complexity Tracking).
/// </summary>
internal sealed class CategoriesEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var categories = api.MapAdminGroup("/categories").WithTags("Catalog").RequirePermission(Permissions.CatalogRead);

        categories.MapGet("/", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListCategoryTree(), token)).ToHttpResult())
            .WithName("listCategoryTree")
            .WithSummary("Every category in order, children under their parent, inactive ones included")
            .Produces<IReadOnlyList<CategoryNode>>();

        categories.MapPost("/", async (CategoryBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCreate(), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("createCategory")
            .WithSummary("Adds a category at the end of its parent's list; the slug is made from the English name when empty")
            .Produces<CategoryView>();

        categories.MapPut("/order", async (IReadOnlyList<CategoryOrderItem> body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new ReorderCategories(body), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("reorderCategories")
            .WithSummary("Arranges the whole tree, two levels at most, or changes nothing")
            .Produces<IReadOnlyList<CategoryNode>>();

        categories.MapGet("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetCategory(id), token)).ToHttpResult())
            .WithName("getCategory")
            .WithSummary("One category with all its fields")
            .Produces<CategoryView>();

        categories.MapPut("/{id:int}", async (int id, CategoryBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToUpdate(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("updateCategory")
            .WithSummary("Replaces a category's fields; turning it off hides it, its children and their products from shoppers")
            .Produces<CategoryView>();

        categories.MapDelete("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new DeleteCategory(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("deleteCategory")
            .WithSummary("Marks a category deleted; refused while it has child categories or products")
            .Produces(StatusCodes.Status204NoContent);
    }
}
