using System.Text.Json.Serialization;
using DarKhadija.Api.Middleware;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace DarKhadija.Api.OpenApi;

/// <summary>Keeps the document the TypeScript client is generated from exact and stable.</summary>
internal static class OpenApiSetup
{
    public static IServiceCollection AddApiOpenApi(this IServiceCollection services)
    {
        services.Configure<JsonOptions>(options =>
        {
            options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
            // Numbers are numbers, so the client does not get "number | string".
            options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict;
            // A missing or null field that the document calls required is a 400, not a null in a use case.
            options.SerializerOptions.RespectNullableAnnotations = true;
            options.SerializerOptions.RespectRequiredConstructorParameters = true;
        });

        return services.AddOpenApi("v1", options =>
        {
            options.OpenApiVersion = OpenApiSpecVersion.OpenApi3_1;
            options.AddDocumentTransformer((document, _, _) =>
            {
                document.Info = new OpenApiInfo { Title = "Dar Khadija API", Version = "v1" };
                document.Servers = []; // The address depends on the machine; clients set their own.
                return Task.CompletedTask;
            });
            options.AddOperationTransformer(DescribeErrorsAsync);
        });
    }

    /// <summary>Every /api/v1 operation can fail with a <see cref="Problem"/>.</summary>
    private static async Task DescribeErrorsAsync(
        OpenApiOperation operation, OpenApiOperationTransformerContext context, CancellationToken cancellationToken)
    {
        if (context.Document is null
            || context.Description.RelativePath?.StartsWith("api/v1/", StringComparison.Ordinal) is not true)
        {
            return;
        }

        var schema = await context.GetOrCreateSchemaAsync(typeof(Problem), cancellationToken: cancellationToken);
        context.Document.AddComponent(nameof(Problem), schema);

        operation.Responses ??= [];
        operation.Responses["default"] = new OpenApiResponse
        {
            Description = "Error",
            Content = new Dictionary<string, IOpenApiMediaType>
            {
                ["application/problem+json"] = new OpenApiMediaType
                {
                    Schema = new OpenApiSchemaReference(nameof(Problem), context.Document),
                },
            },
        };
    }
}
