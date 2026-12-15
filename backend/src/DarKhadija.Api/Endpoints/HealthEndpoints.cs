using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace DarKhadija.Api.Endpoints;

/// <summary>Outside /api/v1, because hosting checks it and its address never changes.</summary>
internal static class HealthEndpoints
{
    public static void MapHealth(this IEndpointRouteBuilder app) => app
        .MapGet("/health", GetHealthAsync)
        .WithName("health")
        .WithTags("System")
        .WithSummary("Health of the API, database and cache")
        .Produces<Health>()
        .Produces<Health>(StatusCodes.Status503ServiceUnavailable);

    private static async Task<JsonHttpResult<Health>> GetHealthAsync(
        HealthCheckService checks, HttpContext context, CancellationToken cancellationToken)
    {
        var report = await checks.CheckHealthAsync(cancellationToken);
        context.Response.Headers.CacheControl = "no-store";

        // Only names and states: descriptions and exceptions may hold server details.
        return TypedResults.Json(
            new Health(report.Status, report.Entries.ToDictionary(
                entry => entry.Key, entry => new HealthEntry(entry.Value.Status))),
            statusCode: report.Status == HealthStatus.Unhealthy
                ? StatusCodes.Status503ServiceUnavailable
                : StatusCodes.Status200OK);
    }
}

internal sealed record Health(HealthStatus Status, IReadOnlyDictionary<string, HealthEntry> Entries);

internal sealed record HealthEntry(HealthStatus Status);
