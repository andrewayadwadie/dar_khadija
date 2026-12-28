using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.WebUtilities;

namespace DarKhadija.Api.Middleware;

/// <summary>The one place that turns failures into HTTP, following contracts/errors.md.</summary>
internal static class ApiErrors
{
    private static readonly TimeSpan DefaultRetryAfter = TimeSpan.FromMinutes(1);

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    /// <summary>Handles exceptions, and error responses that have no body.</summary>
    public static IApplicationBuilder UseApiErrors(this IApplicationBuilder app) => app
        .UseExceptionHandler(new ExceptionHandlerOptions { ExceptionHandler = WriteExceptionAsync })
        .UseStatusCodePages(pages => WriteAsync(pages.HttpContext, pages.HttpContext.Response.StatusCode));

    public static void UseApiErrors(this RateLimiterOptions options)
    {
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        options.OnRejected = async (rejected, _) =>
        {
            var wait = rejected.Lease.TryGetMetadata(MetadataName.RetryAfter, out var value) ? value : DefaultRetryAfter;
            await WriteAsync(rejected.HttpContext, new Error(
                CodeFor(StatusCodes.Status429TooManyRequests), "Too many requests.", ErrorType.RateLimited) { RetryAfter = wait });
        };
    }

    /// <summary>200 with the value, or the error as a problem response.</summary>
    public static IResult ToHttpResult<T>(this Result<T> result) =>
        result.IsSuccess ? Results.Ok(result.Value) : new ErrorResult(result.Error);

    /// <summary>200 with the value as the caller should see it, or the error.</summary>
    public static IResult ToHttpResult<T, TResponse>(this Result<T> result, Func<T, TResponse> map) =>
        result.IsSuccess ? Results.Ok(map(result.Value)) : new ErrorResult(result.Error);

    /// <summary>204, or the error.</summary>
    public static IResult ToHttpResult(this Result<Unit> result) =>
        result.IsSuccess ? Results.NoContent() : new ErrorResult(result.Error);

    private static Task WriteExceptionAsync(HttpContext context)
    {
        var exception = context.Features.GetRequiredFeature<IExceptionHandlerFeature>().Error;

        if (exception is BadHttpRequestException badRequest)
        {
            return WriteAsync(context, badRequest.StatusCode);
        }

        return context.RequestServices.GetRequiredService<IExceptionTranslator>().Translate(exception) is { } error
            ? WriteAsync(context, error)
            : WriteAsync(context, StatusCodes.Status500InternalServerError);
    }

    private static Task WriteAsync(HttpContext context, int status) => WriteAsync(context, status, CodeFor(status), null);

    /// <summary>For a middleware that answers itself.</summary>
    public static Task WriteAsync(HttpContext context, Error error) =>
        WriteAsync(context, StatusFor(error.Type), error.Code, error);

    private static Task WriteAsync(HttpContext context, int status, string code, Error? error)
    {
        int? seconds = error?.RetryAfter is { } wait ? Math.Max(1, (int)Math.Ceiling(wait.TotalSeconds)) : null;
        if (seconds is not null)
        {
            context.Response.Headers.RetryAfter = seconds.Value.ToString(CultureInfo.InvariantCulture);
        }

        var problem = new Problem
        {
            Title = ReasonPhrases.GetReasonPhrase(status) is { Length: > 0 } title ? title : "Error",
            Status = status,
            Detail = status >= 500 ? null : error?.Message, // Server failures never explain themselves to callers.
            Instance = context.Request.Path,
            Code = code,
            TraceId = context.TraceIdentifier,
            Errors = error?.Fields,
            LockoutEndsAt = error?.LockoutEndsAt,
            Missing = error?.Missing,
            ProductCount = error?.ProductCount,
            RetryAfterSeconds = seconds,
            AttemptsLeft = error?.AttemptsLeft,
            Remaining = error?.Remaining,
        };

        context.Response.Headers.CacheControl = "no-store";
        context.Response.StatusCode = status;
        return context.Response.WriteAsJsonAsync(problem, Json, "application/problem+json", context.RequestAborted);
    }

    private static int StatusFor(ErrorType type) => type switch
    {
        ErrorType.Validation => StatusCodes.Status400BadRequest,
        ErrorType.Unauthorized => StatusCodes.Status401Unauthorized,
        ErrorType.Forbidden => StatusCodes.Status403Forbidden,
        ErrorType.NotFound => StatusCodes.Status404NotFound,
        ErrorType.Conflict => StatusCodes.Status409Conflict,
        ErrorType.Gone => StatusCodes.Status410Gone,
        ErrorType.RateLimited => StatusCodes.Status429TooManyRequests,
        ErrorType.Unavailable => StatusCodes.Status503ServiceUnavailable,
        ErrorType.ProviderFailed => StatusCodes.Status502BadGateway,
        _ => StatusCodes.Status500InternalServerError,
    };

    private static string CodeFor(int status) => status switch
    {
        StatusCodes.Status400BadRequest => "VALIDATION_FAILED",
        StatusCodes.Status429TooManyRequests => "RATE_LIMITED",
        StatusCodes.Status503ServiceUnavailable => "SERVICE_UNAVAILABLE",
        >= 500 => "UNEXPECTED_ERROR",
        // The standard name: 404 is NOT_FOUND, 405 is METHOD_NOT_ALLOWED.
        _ => ReasonPhrases.GetReasonPhrase(status).ToUpperInvariant().Replace(' ', '_'),
    };

    private sealed class ErrorResult(Error error) : IResult
    {
        public Task ExecuteAsync(HttpContext httpContext) => WriteAsync(httpContext, error);
    }
}
