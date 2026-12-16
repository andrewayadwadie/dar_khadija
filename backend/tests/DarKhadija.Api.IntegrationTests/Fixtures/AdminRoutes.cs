using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

internal static class AdminRoutes
{
    private const string Prefix = "/api/v1/admin";

    /// <summary>What the running API really serves, such as "PUT /users/{id:int}".</summary>
    public static IReadOnlyList<string> Of(AdminApi api) =>
    [
        .. api.Services.GetServices<EndpointDataSource>()
            .SelectMany(source => source.Endpoints).OfType<RouteEndpoint>()
            .Select(endpoint => (Path: "/" + endpoint.RoutePattern.RawText!.Trim('/'), endpoint.Metadata))
            .Where(endpoint => endpoint.Path.StartsWith(Prefix, StringComparison.OrdinalIgnoreCase))
            .SelectMany(endpoint => endpoint.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods
                .Select(method => $"{method} {endpoint.Path[Prefix.Length..]}"))
            .Distinct().Order(StringComparer.Ordinal),
    ];
}
