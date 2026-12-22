using System.ComponentModel;
using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Search;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Admin;

/// <summary>What shoppers search for, and what the team does about it: popular searches and synonyms (008 US4).</summary>
internal sealed class SearchEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        api.MapAdminGroup("/insights").WithTags("Search").RequirePermission(Permissions.CatalogRead)
            .MapGet("/search", async (
                    [FromQuery, Description("First day, in Cairo.")] DateOnly? from,
                    [FromQuery, Description("Last day, in Cairo, included.")] DateOnly? to,
                    IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetSearchInsights(from, to), token)).ToHttpResult())
            .WithName("getSearchInsights")
            .WithSummary("The 20 texts searched most and the 20 that matched nothing, with how often")
            .Produces<SearchInsights>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        var popular = api.MapAdminGroup("/popular-searches").WithTags("Search").RequirePermission(Permissions.CatalogRead);

        popular.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListPopularSearches(), token)).ToHttpResult())
            .WithName("listPopularSearches")
            .WithSummary("The searches offered to shoppers before they type, in order")
            .Produces<IReadOnlyList<PopularSearchText>>();

        popular.MapPut("", async (PopularSearchesBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new SavePopularSearches(body.Items), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("savePopularSearches")
            .WithSummary("Replaces the whole list: at most 5 texts of up to 60 characters, each in both languages")
            .Produces<IReadOnlyList<PopularSearchText>>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        var synonyms = api.MapAdminGroup("/search-synonyms").WithTags("Search").RequirePermission(Permissions.CatalogRead);

        synonyms.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListSynonymGroups(), token)).ToHttpResult())
            .WithName("listSynonymGroups")
            .WithSummary("Every group of words that mean the same, the newest first")
            .Produces<IReadOnlyList<SynonymGroupView>>();

        synonyms.MapPost("", async (SynonymGroupBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new CreateSynonymGroup(body.Words), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("createSynonymGroup")
            .WithSummary("Joins 2 to 10 single words; one that another group has gives 409 SYNONYM_WORD_TAKEN with that word")
            .Produces<SynonymGroupView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict);

        synonyms.MapPut("/{id:int}", async (int id, SynonymGroupBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new UpdateSynonymGroup(id, body.Words), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("updateSynonymGroup")
            .WithSummary("Replaces the words of a group")
            .Produces<SynonymGroupView>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        synonyms.MapDelete("/{id:int}", async (int id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new DeleteSynonymGroup(id), token)).ToHttpResult())
            .RequirePermission(Permissions.CatalogWrite)
            .WithName("deleteSynonymGroup")
            .WithSummary("Its words no longer find each other")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound);
    }
}

/// <param name="Items">The whole list, in the order shoppers see it.</param>
public sealed record PopularSearchesBody(IReadOnlyList<PopularSearchText> Items);

/// <param name="Words">2 to 10 single words, in either language.</param>
public sealed record SynonymGroupBody(IReadOnlyList<string> Words);
