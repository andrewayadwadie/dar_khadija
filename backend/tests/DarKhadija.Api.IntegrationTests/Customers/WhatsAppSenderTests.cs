using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Customers;
using DarKhadija.Infrastructure.WhatsApp;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>
/// T006 (010) and T005 (016): how codes go to WhatsApp, what happens when that fails, and what the API needs to start.
/// </summary>
public sealed class WhatsAppSenderTests : IAsyncLifetime
{
    private const string Code = "482913";

    private static readonly PhoneNumber Phone = PhoneNumber.CreateEgyptianMobile("01012345678").Value;

    private readonly LogCapture _logs = new();
    private readonly FakeClock _clock = new();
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
            services.AddSingleton<ILogEventSink>(_logs).AddSingleton<IClock>(_clock);
            _whatsApp.Use(services);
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
              },
              "biz_opaque_callback_data": "code:{{new DateTimeOffset(_clock.UtcNow).ToUnixTimeMilliseconds()}}"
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
        _whatsApp.Answers.Enqueue(MetaAnswer.Refuses(1, HttpStatusCode.InternalServerError));

        Assert.True((await SendAsync()).IsSuccess);

        Assert.Equal(2, _whatsApp.Calls.Count);
    }

    [Fact]
    public async Task No_answer_in_five_seconds_is_tried_once_more()
    {
        _whatsApp.Answers.Enqueue(MetaAnswer.Silence);

        Assert.True((await SendAsync()).IsSuccess);

        Assert.Equal(2, _whatsApp.Calls.Count);
    }

    [Fact]
    public async Task Two_server_errors_are_a_failure()
    {
        _whatsApp.Answers.Enqueue(MetaAnswer.Refuses(1, HttpStatusCode.BadGateway));
        _whatsApp.Answers.Enqueue(MetaAnswer.Refuses(1, HttpStatusCode.ServiceUnavailable));

        AssertFailed(await SendAsync());

        Assert.Equal(2, _whatsApp.Calls.Count);
    }

    [Theory]
    [InlineData(HttpStatusCode.BadRequest)]
    [InlineData(HttpStatusCode.Unauthorized)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    public async Task A_refusal_is_final(HttpStatusCode status)
    {
        _whatsApp.Answers.Enqueue(MetaAnswer.Refuses(MetaAnswer.NoWhatsApp, status));

        AssertFailed(await SendAsync());

        Assert.Single(_whatsApp.Calls);
        Assert.Contains(_logs.Everything(), line => line.Contains("131026", StringComparison.Ordinal)); // Meta's own error code.
    }

    [Fact]
    public async Task The_log_holds_no_phone_no_code_and_no_token()
    {
        _whatsApp.Answers.Enqueue(MetaAnswer.Refuses(1, HttpStatusCode.InternalServerError));
        _whatsApp.Answers.Enqueue(MetaAnswer.Refuses(MetaAnswer.NoWhatsApp));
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
    [InlineData("WhatsApp:AppSecret", "")]
    [InlineData("WhatsApp:VerifyToken", "")]
    [InlineData("WhatsApp:Mode", "")]
    [InlineData("WhatsApp:Mode", "Sometimes")]
    [InlineData("Storefront:PublicAddress", "")]
    [InlineData("Storefront:PublicAddress", "shop.example.com")]
    [InlineData("Storefront:PublicAddress", "http://shop.example.com")]
    [InlineData("Auth:OtpKey", "")]
    [InlineData("Otp:FixedCode", "123456")]
    public async Task Outside_development_the_api_does_not_start_with_a_bad_setting(string name, string value)
    {
        await using var api = Outside(new() { [name] = value });

        var failure = Assert.Throws<InvalidOperationException>(() => api.Server);

        Assert.Contains(name, failure.Message, StringComparison.Ordinal);
        Assert.DoesNotContain("Sometimes", failure.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("")]
    [InlineData("nobody")]
    public async Task With_the_test_mailbox_the_api_needs_its_address(string mailbox)
    {
        await using var api = Outside(new() { ["WhatsApp:Mode"] = "Mailbox", ["WhatsApp:Mailbox"] = mailbox });

        Assert.Contains("WhatsApp:Mailbox", Assert.Throws<InvalidOperationException>(() => api.Server).Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task With_the_test_mailbox_no_account_at_meta_is_needed_and_every_start_says_so()
    {
        for (var start = 1; start <= 2; start++)
        {
            var logs = new LogCapture();
            await using var api = Outside(
                new()
                {
                    ["WhatsApp:Mode"] = "Mailbox",
                    ["WhatsApp:Mailbox"] = "whatsapp@example.com",
                    ["WhatsApp:PhoneNumberId"] = "",
                    ["WhatsApp:AccessToken"] = "",
                    ["WhatsApp:ApiVersion"] = "",
                    ["WhatsApp:OtpTemplate"] = "",
                    ["WhatsApp:PhoneChangedTemplate"] = "",
                    ["WhatsApp:AppSecret"] = "",
                    ["WhatsApp:VerifyToken"] = "",
                },
                logs);

            Assert.IsType<MailboxSender>(api.Services.GetRequiredService<IOtpSender>());
            Assert.IsType<MailboxSender>(api.Services.GetRequiredService<INotificationSender>());
            var line = Assert.Single(logs.Everything(), line => line.Contains("WhatsApp:Mode is Mailbox", StringComparison.Ordinal));
            Assert.DoesNotContain("whatsapp@example.com", line, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task With_an_account_at_meta_nothing_goes_to_the_mailbox()
    {
        Assert.IsType<WhatsAppSender>(Sender);
        Assert.IsType<MetaNotificationSender>(_api.Services.GetRequiredService<INotificationSender>());
        await SendAsync();
        Assert.DoesNotContain(_logs.Everything(), line => line.Contains("Mailbox", StringComparison.Ordinal));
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
        Assert.IsType<MailboxSender>(api.Services.GetRequiredService<INotificationSender>()); // Of the test mailbox in Docker.
    }

    private static ApiFactory Outside(Dictionary<string, string> settings, LogCapture? logs = null) =>
        new(Backing.DeadSql, Backing.DeadRedis)
        {
            EnvironmentName = Environments.Staging,
            Settings = settings,
            TestServices = services => services.AddSingleton<ILogEventSink>(logs ?? new LogCapture()),
        };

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
}
