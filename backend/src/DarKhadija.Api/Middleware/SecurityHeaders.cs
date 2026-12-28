namespace DarKhadija.Api.Middleware;

/// <summary>On an endpoint whose answer is a page with scripts, so the policy for data would leave it empty.</summary>
internal sealed class ShowsPage;

/// <summary>
/// What every answer tells the browser (016 FR-008). The API gives data, so nothing in an answer may be run, loaded or
/// framed. HSTS comes from the proxy in front, which is what speaks HTTPS.
/// </summary>
internal static class SecurityHeaders
{
    // "default-src" does not cover who may frame the answer.
    private const string Policy = "default-src 'none'; frame-ancestors 'none'";

    public static IApplicationBuilder UseSecurityHeaders(this IApplicationBuilder app) => app.Use((context, next) =>
    {
        // Set at the last moment, because the error handler clears the headers.
        context.Response.OnStarting(() =>
        {
            var headers = context.Response.Headers;
            headers.XContentTypeOptions = "nosniff";
            headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
            if (context.GetEndpoint()?.Metadata.GetMetadata<ShowsPage>() is null)
            {
                headers.ContentSecurityPolicy = Policy;
            }

            return Task.CompletedTask;
        });
        return next(context);
    });
}
