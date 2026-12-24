using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Threading.RateLimiting;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests;

/// <summary>Every row of contracts/errors.md, on a minimal host with no database.</summary>
public sealed class ErrorShapeTests : IAsyncLifetime
{
    private const string Secret = "Server=prod;Password=hunter2";

    private WebApplication _app = null!;
    private HttpClient _client = null!;

    public async ValueTask InitializeAsync()
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = Environments.Development });
        builder.WebHost.UseTestServer();
        builder.Services.AddSingleton<IExceptionTranslator, FakeTranslator>();
        builder.Services.AddRateLimiter(options =>
        {
            options.UseApiErrors();
            options.AddFixedWindowLimiter("once", limiter =>
            {
                limiter.PermitLimit = 1;
                limiter.Window = TimeSpan.FromMinutes(1);
                limiter.QueueProcessingOrder = QueueProcessingOrder.OldestFirst;
            });
        });

        _app = builder.Build();
        _app.UseCorrelationId();
        _app.UseApiErrors();
        _app.UseRateLimiter();

        foreach (var type in Enum.GetValues<ErrorType>())
        {
            _app.MapGet($"/result/{type}", () => ToHttp(new Error("SOME_CODE", Secret, type)));
        }

        _app.MapGet("/invalid", () => ToHttp(new Error("VALIDATION_FAILED", "Invalid.", ErrorType.Validation)
        {
            Fields = new Dictionary<string, string[]> { ["phone"] = ["Required."] },
        }));
        _app.MapGet("/missing-pounds", () => ToHttp(new Error("COUPON_MIN_SUBTOTAL", "Too little.", ErrorType.Conflict) { Remaining = 250.5m }));
        _app.MapPost("/body", (Body body) => body.Count);
        _app.MapGet("/status/{code:int}", (int code) => Results.StatusCode(code));
        _app.MapGet("/crash", string () => throw new InvalidOperationException(Secret));
        _app.MapGet("/db-down", string () => throw new TimeoutException(Secret));
        _app.MapGet("/limited", () => "ok").RequireRateLimiting("once");

        await _app.StartAsync(TestContext.Current.CancellationToken);
        _client = _app.GetTestClient();
    }

    public async ValueTask DisposeAsync()
    {
        _client.Dispose();
        await _app.DisposeAsync();
    }

    [Theory]
    [InlineData(ErrorType.Validation, 400)]
    [InlineData(ErrorType.Unauthorized, 401)]
    [InlineData(ErrorType.Forbidden, 403)]
    [InlineData(ErrorType.NotFound, 404)]
    [InlineData(ErrorType.Conflict, 409)]
    [InlineData(ErrorType.Gone, 410)]
    [InlineData(ErrorType.RateLimited, 429)]
    [InlineData(ErrorType.Unexpected, 500)]
    [InlineData(ErrorType.ProviderFailed, 502)]
    [InlineData(ErrorType.Unavailable, 503)]
    public async Task Failed_result_keeps_its_code(ErrorType type, int status)
    {
        var response = await GetAsync($"/result/{type}");

        await AssertProblemAsync(response, status, "SOME_CODE");
    }

    [Fact]
    public async Task Validation_failure_lists_errors_per_field()
    {
        var problem = await AssertProblemAsync(await GetAsync("/invalid"), 400, "VALIDATION_FAILED");

        Assert.Equal("Required.", problem.GetProperty("errors").GetProperty("phone")[0].GetString());
    }

    [Fact]
    public async Task A_minimum_says_what_is_missing()
    {
        var problem = await AssertProblemAsync(await GetAsync("/missing-pounds"), 409, "COUPON_MIN_SUBTOTAL");
        var other = await AssertProblemAsync(await GetAsync("/invalid"), 400, "VALIDATION_FAILED");

        Assert.Equal(250.5m, problem.GetProperty("remaining").GetDecimal());
        Assert.False(other.TryGetProperty("remaining", out _));
    }

    [Theory]
    [InlineData("{ broken")]
    [InlineData("""{ "count": "many" }""")]
    public async Task Unreadable_body_is_a_validation_failure(string json)
    {
        using var content = new StringContent(json, System.Text.Encoding.UTF8, "application/json");
        var response = await _client.PostAsync(new Uri("/body", UriKind.Relative), content, TestContext.Current.CancellationToken);

        await AssertProblemAsync(response, 400, "VALIDATION_FAILED");
    }

    [Theory]
    [InlineData("/status/401", 401, "UNAUTHORIZED")]
    [InlineData("/status/403", 403, "FORBIDDEN")]
    [InlineData("/missing", 404, "NOT_FOUND")]
    [InlineData("/status/409", 409, "CONFLICT")]
    [InlineData("/body", 405, "METHOD_NOT_ALLOWED")]
    public async Task Empty_error_response_gets_a_body(string path, int status, string code) =>
        await AssertProblemAsync(await GetAsync(path), status, code);

    [Fact]
    public async Task Too_many_requests_says_when_to_retry()
    {
        await GetAsync("/limited");
        var response = await GetAsync("/limited");

        await AssertProblemAsync(response, 429, "RATE_LIMITED");
        Assert.True(response.Headers.RetryAfter?.Delta > TimeSpan.Zero);
    }

    [Theory]
    [InlineData("/crash", 500, "UNEXPECTED_ERROR")]
    [InlineData("/db-down", 503, "SERVICE_UNAVAILABLE")]
    [InlineData("/result/Unexpected", 500, "SOME_CODE")]
    [InlineData("/result/Unavailable", 503, "SOME_CODE")]
    public async Task Server_failures_never_reveal_details_even_in_development(string path, int status, string code)
    {
        var response = await GetAsync(path);

        await AssertProblemAsync(response, status, code);
        var body = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        Assert.DoesNotContain("hunter2", body);
        Assert.DoesNotContain("Exception", body);
        Assert.DoesNotContain("   at ", body);
    }

    [Fact]
    public async Task A_browser_gets_the_same_json()
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/missing");
        request.Headers.Accept.ParseAdd("text/html");

        await AssertProblemAsync(await _client.SendAsync(request, TestContext.Current.CancellationToken), 404, "NOT_FOUND");
    }

    [Theory]
    [InlineData("abc-123")]
    [InlineData("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")]
    public async Task Valid_correlation_id_is_kept(string id) => Assert.Equal(id, await SendWithCorrelationIdAsync(id));

    [Theory]
    [InlineData("has space")]
    [InlineData("under_score")]
    [InlineData("عربي")]
    [InlineData("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")]
    public async Task Invalid_correlation_id_is_replaced(string id)
    {
        var returned = await SendWithCorrelationIdAsync(id);

        Assert.NotEqual(id, returned);
        Assert.Matches("^[A-Za-z0-9-]{1,64}$", returned);
    }

    private async Task<string> SendWithCorrelationIdAsync(string id)
    {
        var context = await _app.GetTestServer().SendAsync(http =>
        {
            http.Request.Path = "/crash";
            http.Request.Headers["X-Correlation-Id"] = id;
        }, TestContext.Current.CancellationToken);
        var returned = context.Response.Headers["X-Correlation-Id"].ToString();

        using var body = await JsonDocument.ParseAsync(
            context.Response.Body, cancellationToken: TestContext.Current.CancellationToken);
        Assert.Equal(returned, body.RootElement.GetProperty("traceId").GetString());
        return returned;
    }

    private Task<HttpResponseMessage> GetAsync(string path) =>
        _client.GetAsync(new Uri(path, UriKind.Relative), TestContext.Current.CancellationToken);

    private static IResult ToHttp(Error error) => Result.Failure<string>(error).ToHttpResult();

    private static async Task<JsonElement> AssertProblemAsync(HttpResponseMessage response, int status, string code)
    {
        Assert.Equal((HttpStatusCode)status, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);

        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);
        Assert.Equal(status, problem.GetProperty("status").GetInt32());
        Assert.Equal(code, problem.GetProperty("code").GetString());
        Assert.NotEmpty(problem.GetProperty("title").GetString()!);
        Assert.Equal(response.Headers.GetValues("X-Correlation-Id").Single(), problem.GetProperty("traceId").GetString());
        return problem;
    }

    private sealed record Body(int Count);

    private sealed class FakeTranslator : IExceptionTranslator
    {
        public Error? Translate(Exception exception) => exception is TimeoutException
            ? new Error("SERVICE_UNAVAILABLE", Secret, ErrorType.Unavailable)
            : null;
    }
}
