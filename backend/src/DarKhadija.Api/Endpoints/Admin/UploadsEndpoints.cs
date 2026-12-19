using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Uploads;

namespace DarKhadija.Api.Endpoints.Admin;

internal sealed class UploadsEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api) => api
        .MapAdminGroup("/uploads").WithTags("Uploads")
        // Settings pictures (003) and category and product pictures (004).
        .RequireAnyPermission(Permissions.SettingsWrite, Permissions.CatalogWrite)
        .MapPost("/images", async (IFormFile? file, IDispatcher dispatcher, CancellationToken token) =>
        {
            await using var content = file?.OpenReadStream() ?? Stream.Null;
            return (await dispatcher.SendAsync(new UploadImage(content, file?.Length ?? 0), token)).ToHttpResult();
        })
        .DisableAntiforgery() // The bearer token is not sent by itself, as a cookie would be.
        .WithName("uploadImage")
        .WithSummary("Stores a JPEG, PNG or WebP picture of at most 8 MB and 40 megapixels as WebP")
        .Produces<UploadedImage>();
}
