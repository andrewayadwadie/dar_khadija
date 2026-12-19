using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Catalog.SizeGuides;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>Size guide tables for a category or a product type (FR-003). Guides are few, so lists are whole.</summary>
internal sealed class SizeGuidesEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var guides = api.MapAdminGroup("/size-guides").WithTags("Catalog").RequirePermission(Permissions.CatalogRead);

        guides.MapGet("/", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListSizeGuides(), token)).ToHttpResult())
            .WithName("listSizeGuides")
            .WithSummary("Every size guide")
            .Produces<IReadOnlyList<SizeGuideView>>();

        guides.MapGet("/find", async (int? categoryId, int? productTypeId, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new FindSizeGuide(categoryId, productTypeId), token)).ToHttpResult())
            .WithName("findSizeGuide")
            .WithSummary("The guide a product shows: its category's, else the parent category's, else its type's")
            .Produces<SizeGuideView>();

        guides.MapPost("/", async (SizeGuideBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCreate(), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("createSizeGuide")
            .WithSummary("Adds the guide of a category or a product type (409 SIZE_GUIDE_TAKEN when it has one)")
            .Produces<SizeGuideView>();

        guides.MapGet("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetSizeGuide(id), token)).ToHttpResult())
            .WithName("getSizeGuide")
            .Produces<SizeGuideView>();

        guides.MapPut("/{id:int}", async (int id, SizeGuideBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToUpdate(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("updateSizeGuide")
            .Produces<SizeGuideView>();

        guides.MapDelete("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new DeleteSizeGuide(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("deleteSizeGuide")
            .Produces(StatusCodes.Status204NoContent);
    }
}
