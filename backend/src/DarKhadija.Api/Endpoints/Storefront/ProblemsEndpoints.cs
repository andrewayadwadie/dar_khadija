using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Problems;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

internal sealed class ProblemsEndpoints : IEndpointGroup
{
    private const int MaxBodyBytes = 16 * 1024;

    public void Map(IEndpointRouteBuilder api) =>
        api.MapPost("/problems", async (ProblemBody body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(
                    new ReportProblem(body.App, body.Kind, body.Message, body.Stack, body.Page, body.Release), token)).ToHttpResult())
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .RequireRateLimiting(ProblemRateLimit.Policy)
            .WithName("reportProblem")
            .WithTags("Problems")
            .WithSummary("Takes an error of a page of the storefront or the dashboard, for the error tracker")
            .WithDescription("Email addresses, long numbers, quoted and Arabic text and everything after a ? are taken out before it is kept, and nothing about the visitor is noted. 20 an hour from one address.")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status413PayloadTooLarge)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);
}

public sealed record ProblemBody(
    [property: Description("Which website it happened on.")] Website App,
    [property: Description("How it was noticed.")] ProblemKind Kind,
    [property: Description("The text of the error.")] string Message,
    [property: Description("Its stack as the browser writes it. Only places in script files are read.")] string? Stack,
    [property: Description("The pattern of the page, such as /ar/account/orders/[number].")] string Page,
    [property: Description("The commit the page was built from.")] string Release);
