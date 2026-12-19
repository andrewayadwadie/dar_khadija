using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Catalog.Lookups;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>
/// The lists the product form picks from. Everyone with catalogue access may read them; Managers and Owners
/// change them. Lists are returned whole (plan.md, Complexity Tracking).
/// </summary>
internal sealed class LookupsEndpoints : IEndpointGroup
{
    private const string Kinds = "product-types, age-groups, colors, sizes, tags, materials, occasions, seasons or fits";

    public void Map(IEndpointRouteBuilder api)
    {
        var lookups = api.MapAdminGroup("/lookups").WithTags("Catalog").RequirePermission(Permissions.CatalogRead);

        lookups.MapGet("/{kind}", async (string kind, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListLookups(kind), token)).ToHttpResult())
            .WithName("listLookups")
            .WithSummary($"Every item of one kind ({Kinds}), in order, with the inactive ones")
            .Produces<IReadOnlyList<LookupView>>();

        lookups.MapPost("/{kind}", async (string kind, LookupBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCreate(kind), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("createLookup")
            .WithSummary("Adds an item at the end of its list; the slug is made from the English name when empty")
            .Produces<LookupView>();

        lookups.MapPut("/{kind}/order", async (string kind, LookupOrderBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new ReorderLookups(kind, body.Ids), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("reorderLookups")
            .WithSummary("Puts every item of the kind (for sizes, of one group) in this order, or none")
            .Produces<IReadOnlyList<LookupView>>();

        lookups.MapPut("/{kind}/{id:int}", async (string kind, int id, LookupBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToUpdate(kind, id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("updateLookup")
            .WithSummary("Replaces an item's fields; an inactive item stays on its products but is no longer offered")
            .Produces<LookupView>();

        lookups.MapDelete("/{kind}/{id:int}", async (string kind, int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new DeleteLookup(kind, id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("deleteLookup")
            .WithSummary("Deletes an item no product uses; one in use gives 409 LOOKUP_IN_USE with productCount")
            .Produces(StatusCodes.Status204NoContent);
    }
}
