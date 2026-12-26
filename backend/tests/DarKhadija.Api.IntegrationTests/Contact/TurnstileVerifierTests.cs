using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Text;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Infrastructure.Contact;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T041 (014, FR-007): what is asked of Cloudflare, what its answers mean, and what the API needs to start.</summary>
public sealed class TurnstileVerifierTests : IAsyncLifetime
{
    private const string Setting = "Turnstile:SecretKey";
    private const string Secret = "0x4AAA-our-secret";
    private const string HerToken = "0.her-token";

    private readonly LogCapture _logs = new();
    private readonly FakeCloudflare _cloudflare = new();
    private readonly ApiFactory _api;

    public TurnstileVerifierTests() => _api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
    {
        EnvironmentName = Environments.Production,
        Settings = new Dictionary<string, string> { [Setting] = Secret },
        TestServices = services =>
        {
            services.AddSingleton<ILogEventSink>(_logs);
            services.AddHttpClient(TurnstileVerifier.HttpClientName).ConfigurePrimaryHttpMessageHandler(() => _cloudflare);
        },
    };

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public ValueTask InitializeAsync() => ValueTask.CompletedTask;

    public async ValueTask DisposeAsync()
    {
        await _api.DisposeAsync();
        _cloudflare.Dispose();
    }

    [Fact]
    public async Task The_token_is_checked_with_our_secret_and_nothing_about_her()
    {
        Assert.Equal(HumanCheck.Passed, await CheckAsync());

        var (address, body) = Assert.Single(_cloudflare.Calls);
        Assert.Equal("POST https://challenges.cloudflare.com/turnstile/v0/siteverify", address);
        Assert.Equal(
            new Dictionary<string, string> { ["secret"] = Secret, ["response"] = HerToken },
            JsonSerializer.Deserialize<Dictionary<string, string>>(body));
    }

    [Theory]
    [InlineData("""{ "success": true, "action": "login" }""")]
    [InlineData("""{ "success": true, "action": "" }""")]
    [InlineData("""{ "success": true }""")]
    [InlineData("""{ "success": false, "error-codes": ["invalid-input-response"] }""")]
    [InlineData("""{ "success": false, "error-codes": ["timeout-or-duplicate"] }""")]
    public async Task A_token_it_does_not_take_or_of_another_form_is_a_failed_check(string answer)
    {
        _cloudflare.Answers.Enqueue(new(HttpStatusCode.OK, answer));

        Assert.Equal(HumanCheck.Failed, await CheckAsync());

        Assert.Empty(_logs.Errors());
    }

    [Theory]
    [InlineData(2048, HumanCheck.Passed, 1)]
    [InlineData(2049, HumanCheck.Failed, 0)]
    public async Task A_token_longer_than_any_of_theirs_is_not_even_asked_about(int length, HumanCheck expected, int calls)
    {
        Assert.Equal(expected, await CheckAsync(new string('z', length)));

        Assert.Equal(calls, _cloudflare.Calls.Count);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public async Task Without_a_token_the_check_could_not_run(string? token)
    {
        Assert.Equal(HumanCheck.Unavailable, await CheckAsync(token));

        Assert.Empty(_cloudflare.Calls);
    }

    [Theory]
    [InlineData(HttpStatusCode.OK, """{ "success": false, "error-codes": ["internal-error"] }""")]
    [InlineData(HttpStatusCode.OK, """{ "success": false, "error-codes": ["something-new"] }""")]
    [InlineData(HttpStatusCode.OK, """{ "success": false }""")]
    [InlineData(HttpStatusCode.OK, "null")]
    [InlineData(HttpStatusCode.OK, "")]
    [InlineData(HttpStatusCode.InternalServerError, """{ "success": true, "action": "contact" }""")]
    [InlineData(HttpStatusCode.Forbidden, "<html>A proxy</html>")]
    public async Task An_answer_that_says_nothing_about_her_is_no_failed_check(HttpStatusCode status, string answer)
    {
        _cloudflare.Answers.Enqueue(new(status, answer));

        Assert.Equal(HumanCheck.Unavailable, await CheckAsync());

        Assert.Single(_cloudflare.Calls); // She is waiting, so it is not asked again.
    }

    [Fact]
    public async Task No_connection_is_no_failed_check()
    {
        _cloudflare.Answers.Enqueue(new(Fails: true));

        Assert.Equal(HumanCheck.Unavailable, await CheckAsync());

        Assert.Single(_cloudflare.Calls);
    }

    [Fact]
    public async Task It_waits_five_seconds_for_an_answer()
    {
        _cloudflare.Answers.Enqueue(null);
        var start = Stopwatch.GetTimestamp();

        Assert.Equal(HumanCheck.Unavailable, await CheckAsync());

        Assert.InRange(Stopwatch.GetElapsedTime(start), TimeSpan.FromSeconds(4.5), TimeSpan.FromSeconds(20));
        Assert.Single(_cloudflare.Calls);
    }

    [Theory]
    [InlineData(HttpStatusCode.OK, "missing-input-secret")]
    [InlineData(HttpStatusCode.OK, "invalid-input-secret")]
    [InlineData(HttpStatusCode.BadRequest, "bad-request")]
    public async Task A_wrong_setting_of_ours_is_an_error_in_the_log_and_not_her_fault(HttpStatusCode status, string code)
    {
        _cloudflare.Answers.Enqueue(new(status, $$"""{ "success": false, "error-codes": ["{{code}}", "invalid-input-response"] }"""));

        Assert.Equal(HumanCheck.Unavailable, await CheckAsync());

        var line = Assert.Single(_logs.Errors());
        Assert.Contains(code, line, StringComparison.Ordinal);
        Assert.Contains(Setting, line, StringComparison.Ordinal);
    }

    [Fact]
    public async Task The_log_holds_no_token_and_no_secret()
    {
        _cloudflare.Answers.Enqueue(new(HttpStatusCode.OK, """{ "success": false, "error-codes": ["invalid-input-secret"] }"""));
        _cloudflare.Answers.Enqueue(new(Fails: true));
        for (var time = 0; time < 3; time++)
        {
            await CheckAsync();
        }

        var lines = _logs.Everything();
        Assert.Contains(lines, line => line.Contains("siteverify", StringComparison.Ordinal)); // The calls themselves are there.
        Assert.All(lines, line =>
        {
            Assert.DoesNotContain(HerToken, line, StringComparison.Ordinal);
            Assert.DoesNotContain(Secret, line, StringComparison.Ordinal);
        });
    }

    /// <summary>With a test key of Cloudflare everyone would pass, or nobody.</summary>
    [Theory]
    [InlineData("")]
    [InlineData("1x0000000000000000000000000000000AA")]
    [InlineData("2x0000000000000000000000000000000AA")]
    [InlineData("3x0000000000000000000000000000000AA")]
    public async Task Outside_development_the_api_does_not_start_without_a_real_key(string key)
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
        {
            EnvironmentName = Environments.Staging,
            Settings = new Dictionary<string, string> { [Setting] = key },
        };

        Assert.Contains(Setting, Assert.Throws<InvalidOperationException>(() => api.Server).Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("XXXX.DUMMY.TOKEN.XXXX", HumanCheck.Passed)]
    [InlineData("anything else", HumanCheck.Failed)]
    [InlineData("", HumanCheck.Unavailable)]
    [InlineData(null, HumanCheck.Unavailable)]
    public async Task In_development_without_a_key_only_their_test_token_passes(string? token, HumanCheck expected)
    {
        await using var api = Development("");

        var verifier = Assert.IsType<LocalHumanVerifier>(api.Services.GetRequiredService<IHumanVerifier>());

        Assert.Equal(expected, await verifier.CheckAsync(token, Token));
    }

    [Fact]
    public async Task In_development_a_real_key_is_used()
    {
        await using var api = Development(Secret);

        Assert.IsType<TurnstileVerifier>(api.Services.GetRequiredService<IHumanVerifier>());
    }

    private static ApiFactory Development(string key) => new(Backing.DeadSql, Backing.DeadRedis)
    {
        Settings = new Dictionary<string, string> { [Setting] = key },
    };

    private Task<HumanCheck> CheckAsync(string? token = HerToken) =>
        _api.Services.GetRequiredService<IHumanVerifier>().CheckAsync(token, Token);

    private sealed record Reply(HttpStatusCode Status = HttpStatusCode.OK, string Body = "", bool Fails = false);

    /// <summary>Lets everyone pass, unless another answer waits. Null never answers.</summary>
    private sealed class FakeCloudflare : HttpMessageHandler
    {
        public ConcurrentQueue<Reply?> Answers { get; } = new();

        public ConcurrentQueue<(string Address, string Body)> Calls { get; } = new();

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls.Enqueue(($"{request.Method} {request.RequestUri}", await request.Content!.ReadAsStringAsync(cancellationToken)));
            if (!Answers.TryDequeue(out var reply))
            {
                reply = new(Body: """{ "success": true, "action": "contact", "hostname": "example.com", "error-codes": [] }""");
            }

            if (reply is null)
            {
                await Task.Delay(Timeout.Infinite, cancellationToken);
            }

            return reply!.Fails
                ? throw new HttpRequestException("No route to host")
                : new HttpResponseMessage(reply.Status) { Content = new StringContent(reply.Body, Encoding.UTF8, "application/json") };
        }
    }
}
