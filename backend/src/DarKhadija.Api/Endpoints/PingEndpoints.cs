using System.Reflection;
using DarKhadija.Application.Abstractions;

namespace DarKhadija.Api.Endpoints;

/// <summary>Proves that the generated client works. Does not touch the database.</summary>
internal sealed class PingEndpoints : IEndpointGroup
{
    private static readonly string Version = typeof(PingEndpoints).Assembly
        .GetCustomAttribute<AssemblyInformationalVersionAttribute>()!.InformationalVersion;

    public void Map(IEndpointRouteBuilder api) => api
        .MapGet("/ping", (IClock clock) => TypedResults.Ok(new Ping(Version, clock.UtcNow)))
        .WithName("ping")
        .WithTags("System")
        .WithSummary("API version and current UTC time");
}

internal sealed record Ping(string Version, DateTime Time);
