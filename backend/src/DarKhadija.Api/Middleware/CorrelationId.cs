using System.Text.RegularExpressions;
using Serilog.Context;

namespace DarKhadija.Api.Middleware;

/// <summary>Gives every request one id, shared by the response header, error bodies and log lines.</summary>
internal static partial class CorrelationId
{
    public const string HeaderName = "X-Correlation-Id";

    public static IApplicationBuilder UseCorrelationId(this IApplicationBuilder app) => app.Use(async (context, next) =>
    {
        var requested = context.Request.Headers[HeaderName].ToString();
        context.TraceIdentifier = ValidId().IsMatch(requested) ? requested : Guid.NewGuid().ToString("N");

        // Set at the last moment, because the error handler clears the headers.
        context.Response.OnStarting(() =>
        {
            context.Response.Headers[HeaderName] = context.TraceIdentifier;
            return Task.CompletedTask;
        });

        using (LogContext.PushProperty(nameof(CorrelationId), context.TraceIdentifier))
        {
            await next(context);
        }
    });

    [GeneratedRegex(@"\A[A-Za-z0-9-]{1,64}\z")]
    private static partial Regex ValidId();
}
