using System.Collections.Concurrent;
using System.Net;
using System.Text;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Customers;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T006: what is sent to WhatsApp, what happens when it fails, and what the API needs to start.</summary>
public sealed class WhatsAppSenderTests : IAsyncLifetime
{
    private const string Code = "482913";

    private static readonly PhoneNumber Phone = PhoneNumber.CreateEgyptianMobile("01012345678").Value;

    private readonly LogCapture _logs = new();
    private readonly FakeWhatsApp _whatsApp = new();
    private readonly ApiFactory _api;

    public WhatsAppSenderTests() => _api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
    {
        EnvironmentName = Environments.Production,
        Settings = new Dictionary<string, string>
        {
            ["WhatsApp:PhoneNumberId"] = "10203040",
            ["WhatsApp:AccessToken"] = "secret-token",
            ["WhatsApp:ApiVersion"] = "v26.0",
            ["WhatsApp:OtpTemplate"] = "sign_in_code",
            ["WhatsApp:PhoneChangedTemplate"] = "phone_changed",
        },
        TestServices = services =>
        {
            services.AddSingleton<ILogEventSink>(_logs);
            services.AddHttpClient(WhatsAppSender.HttpClientName).ConfigurePrimaryHttpMessageHandler(() => _whatsApp);
        },
    };

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private IOtpSender Sender => _api.Services.GetRequiredService<IOtpSender>();

    public ValueTask InitializeAsync() => ValueTask.CompletedTask;

    public async ValueTask DisposeAsync()
    {
        await _api.DisposeAsync();
        _whatsApp.Dispose();
    }

    [Theory]
    [InlineData(Language.Ar, "ar")]
    [InlineData(Language.En, "en")]
    public async Task The_code_goes_out_in_the_template_and_its_copy_button(Language language, string languageCode)
    {
        Assert.True((await Sender.SendCodeAsync(Phone, Code, language, Token)).IsSuccess);

        var call = Assert.Single(_whatsApp.Calls);
        Assert.Equal("POST https://graph.facebook.com/v26.0/10203040/messages", call.Address);
        Assert.Equal("Bearer secret-token", call.Authorization);
        AssertJson(
            $$"""
            {
              "messaging_product": "whatsapp",
              "recipient_type": "individual",
              "to": "201012345678",
              "type": "template",
              "template": {
                "name": "sign_in_code",
                "language": { "code": "{{languageCode}}" },
                "components": [
                  { "type": "body", "parameters": [{ "type": "text", "text": "482913" }] },
                  { "type": "button", "sub_type": "url", "index": "0", "parameters": [{ "type": "text", "text": "482913" }] }
                ]
              }
            }
            """,
            call.Body);
    }

    [Fact]
    public async Task The_alert_names_no_number()
    {
        Assert.True((await Sender.SendPhoneChangedAsync(Phone, Language.Ar, Token)).IsSuccess);

        AssertJson(
            """
            {
              "messaging_product": "whatsapp",
              "recipient_type": "individual",
              "to": "201012345678",
              "type": "template",
              "template": { "name": "phone_changed", "language": { "code": "ar" } }
            }
            """,
            Assert.Single(_whatsApp.Calls).Body);
    }

    [Fact]
    public async Task A_server_error_is_tried_once_more()
    {
        _whatsApp.Answers.Enqueue(HttpStatusCode.InternalServerError);

        Assert.True((await SendAsync()).IsSuccess);

        Assert.Equal(2, _whatsApp.Calls.Count);
    }

    [Fact]
    public async Task No_answer_in_five_seconds_is_tried_once_more()
    {
        _whatsApp.Answers.Enqueue(null);

        Assert.True((await SendAsync()).IsSuccess);

        Assert.Equal(2, _whatsApp.Calls.Count);
    }

    [Fact]
    public async Task Two_server_errors_are_a_failure()
    {
        _whatsApp.Answers.Enqueue(HttpStatusCode.BadGateway);
        _whatsApp.Answers.Enqueue(HttpStatusCode.ServiceUnavailable);

        AssertFailed(await SendAsync());

        Assert.Equal(2, _whatsApp.Calls.Count);
    }

    [Theory]
    [InlineData(HttpStatusCode.BadRequest)]
    [InlineData(HttpStatusCode.Unauthorized)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    public async Task A_refusal_is_final(HttpStatusCode status)
    {
        _whatsApp.Answers.Enqueue(status);

        AssertFailed(await SendAsync());

        Assert.Single(_whatsApp.Calls);
        Assert.Contains(_logs.Everything(), line => line.Contains("131026", StringComparison.Ordinal)); // Meta's own error code.
    }

    [Fact]
    public async Task The_log_holds_no_phone_no_code_and_no_token()
    {
        _whatsApp.Answers.Enqueue(HttpStatusCode.InternalServerError);
        _whatsApp.Answers.Enqueue(HttpStatusCode.BadRequest);
        AssertFailed(await SendAsync());
        Assert.True((await SendAsync()).IsSuccess);
        await Sender.SendPhoneChangedAsync(Phone, Language.En, Token);

        var lines = _logs.Everything();
        Assert.NotEmpty(lines);
        Assert.All(lines, line =>
        {
            Assert.DoesNotContain("1012345678", line, StringComparison.Ordinal);
            Assert.DoesNotContain(Code, line, StringComparison.Ordinal);
            Assert.DoesNotContain("secret-token", line, StringComparison.Ordinal);
        });
    }

    [Theory]
    [InlineData("WhatsApp:PhoneNumberId", "")]
    [InlineData("WhatsApp:AccessToken", "")]
    [InlineData("WhatsApp:ApiVersion", "")]
    [InlineData("WhatsApp:OtpTemplate", "")]
    [InlineData("WhatsApp:PhoneChangedTemplate", "")]
    [InlineData("Auth:OtpKey", "")]
    [InlineData("Otp:FixedCode", "123456")]
    public async Task Outside_development_the_api_does_not_start_with_a_bad_setting(string name, string value)
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
        {
            EnvironmentName = Environments.Staging,
            Settings = new Dictionary<string, string> { [name] = value },
        };

        var failure = Assert.Throws<InvalidOperationException>(() => api.Server);

        Assert.Contains(name, failure.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("12345")]
    [InlineData("12345a")]
    public async Task A_fixed_code_must_look_like_a_code(string code)
    {
        await using var api = Development(code);

        Assert.Contains("Otp:FixedCode", Assert.Throws<InvalidOperationException>(() => api.Server).Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task In_development_nothing_is_sent_and_no_setting_is_needed()
    {
        await using var api = Development("123456");

        Assert.IsType<ConsoleOtpSender>(api.Services.GetRequiredService<IOtpSender>());
    }

    private static ApiFactory Development(string fixedCode) => new(Backing.DeadSql, Backing.DeadRedis)
    {
        Settings = new Dictionary<string, string>
        {
            ["Otp:FixedCode"] = fixedCode,
            ["WhatsApp:PhoneNumberId"] = "",
            ["WhatsApp:AccessToken"] = "",
            ["Auth:OtpKey"] = "",
        },
    };

    private static void AssertFailed(Result result) =>
        Assert.Equal(("OTP_PROVIDER_FAILED", ErrorType.ProviderFailed), (result.Error.Code, result.Error.Type));

    private static void AssertJson(string expected, string actual) => Assert.True(
        JsonElement.DeepEquals(JsonSerializer.Deserialize<JsonElement>(expected), JsonSerializer.Deserialize<JsonElement>(actual)), actual);

    private async Task<Result> SendAsync() => await Sender.SendCodeAsync(Phone, Code, Language.Ar, Token);

    private sealed record Call(string Address, string? Authorization, string Body);

    /// <summary>Accepts every message, unless another answer waits. Null never answers.</summary>
    private sealed class FakeWhatsApp : HttpMessageHandler
    {
        public ConcurrentQueue<HttpStatusCode?> Answers { get; } = new();

        public ConcurrentQueue<Call> Calls { get; } = new();

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls.Enqueue(new Call(
                $"{request.Method} {request.RequestUri}",
                request.Headers.Authorization?.ToString(),
                await request.Content!.ReadAsStringAsync(cancellationToken)));
            if (!Answers.TryDequeue(out var status))
            {
                status = HttpStatusCode.OK;
            }

            if (status is null)
            {
                await Task.Delay(Timeout.Infinite, cancellationToken);
            }

            // Meta repeats the number in some of its messages, so none of them may reach the log.
            var body = status == HttpStatusCode.OK
                ? """{ "messaging_product": "whatsapp", "messages": [{ "id": "wamid.1" }] }"""
                : """{ "error": { "message": "Undeliverable to 201012345678", "code": 131026 } }""";
            return new HttpResponseMessage(status!.Value) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        }
    }
}
