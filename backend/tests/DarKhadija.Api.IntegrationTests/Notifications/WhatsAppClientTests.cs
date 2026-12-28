using System.Diagnostics;
using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.ValueObjects;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Notifications;

/// <summary>T005 (016, plan.md, Sending with WhatsApp): how a message goes to Meta, and what its answers mean.</summary>
public sealed class WhatsAppClientTests : IAsyncLifetime
{
    private static readonly PhoneNumber Phone = PhoneNumber.CreateEgyptianMobile("01012345678").Value;

    private static readonly MessageMark Mark = MessageMark.ForOrder(42, 2);

    private readonly LogCapture _logs = new();
    private readonly FakeWhatsApp _whatsApp = new();
    private readonly ApiFactory _api;

    public WhatsAppClientTests() => _api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
    {
        EnvironmentName = Environments.Production,
        Settings = new Dictionary<string, string>
        {
            ["WhatsApp:PhoneNumberId"] = "10203040",
            ["WhatsApp:AccessToken"] = "secret-token",
            ["WhatsApp:ApiVersion"] = "v26.0",
        },
        TestServices = services =>
        {
            services.WithoutOutboxJob().AddSingleton<ILogEventSink>(_logs);
            _whatsApp.Use(services);
        },
    };

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public ValueTask InitializeAsync() => ValueTask.CompletedTask;

    public async ValueTask DisposeAsync()
    {
        await _api.DisposeAsync();
        _whatsApp.Dispose();
    }

    [Fact]
    public async Task A_message_goes_out_with_its_values_its_button_and_its_mark()
    {
        var answer = await SendAsync();

        Assert.Equal(new SendingAnswer(SendingOutcome.Taken, "wamid.1"), answer);
        var call = Assert.Single(_whatsApp.Calls);
        Assert.Equal("POST https://graph.facebook.com/v26.0/10203040/messages", call.Address);
        Assert.Equal("Bearer secret-token", call.Authorization);
        var expected = JsonSerializer.Deserialize<JsonElement>(
            """
            {
              "messaging_product": "whatsapp",
              "recipient_type": "individual",
              "to": "201012345678",
              "type": "template",
              "template": {
                "name": "dk_order_placed_coupon",
                "language": { "code": "en" },
                "components": [
                  { "type": "body", "parameters": [
                    { "type": "text", "text": "DK-7F3K9" }, { "type": "text", "text": "1,250 EGP" }, { "type": "text", "text": "100 EGP" }] },
                  { "type": "button", "sub_type": "url", "index": "0", "parameters": [{ "type": "text", "text": "DK-7F3K9" }] }
                ]
              },
              "biz_opaque_callback_data": "order:42:2"
            }
            """);
        Assert.True(JsonElement.DeepEquals(expected, JsonSerializer.Deserialize<JsonElement>(call.Body)), call.Body);
    }

    [Theory]
    [InlineData(131026, true)] // No WhatsApp on this number.
    [InlineData(131030, true)] // Not one of the numbers of an account that is being tried out.
    [InlineData(131049, false)]
    [InlineData(132001, false)] // The template is not approved (yet), or has another name.
    [InlineData(130429, false)]
    [InlineData(190, false)] // The token ran out.
    public async Task A_refusal_says_whether_it_is_the_number(int code, bool hasNoWhatsApp)
    {
        _whatsApp.Answers.Enqueue(MetaAnswer.Refuses(code));

        Assert.Equal(new SendingAnswer(SendingOutcome.Refused, Code: code, HasNoWhatsApp: hasNoWhatsApp), await SendAsync());

        Assert.Single(_whatsApp.Calls);
        Assert.Contains(_logs.Everything(), line => line.Contains($"error code {code}", StringComparison.Ordinal));
        Assert.Equal(!hasNoWhatsApp, _logs.Errors().Any(line => line.StartsWith("WhatsApp refused", StringComparison.Ordinal)));
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    public async Task A_message_is_never_repeated_here(HttpStatusCode status)
    {
        _whatsApp.Answers.Enqueue(MetaAnswer.Refuses(131000, status));

        Assert.Equal(SendingOutcome.Refused, (await SendAsync()).Outcome);

        Assert.Single(_whatsApp.Calls);
    }

    [Fact]
    public async Task A_refusal_that_cannot_be_read_is_still_one()
    {
        _whatsApp.Answers.Enqueue(new MetaAnswer(HttpStatusCode.BadGateway, "<html>Bad gateway</html>"));

        Assert.Equal(SendingAnswer.Refused(null, hasNoWhatsApp: false), await SendAsync());
    }

    [Fact]
    public async Task A_yes_that_cannot_be_read_is_still_one()
    {
        _whatsApp.Answers.Enqueue(new MetaAnswer(HttpStatusCode.OK, "{ \"messages\": "));

        Assert.Equal(SendingAnswer.Taken(null), await SendAsync());
    }

    [Fact]
    public async Task Nobody_there_means_that_nothing_was_sent()
    {
        _whatsApp.Answers.Enqueue(MetaAnswer.Away);

        Assert.Equal(SendingAnswer.NotReached, await SendAsync());

        Assert.Single(_whatsApp.Calls);
    }

    [Fact]
    public async Task A_line_that_breaks_after_the_request_leaves_it_open()
    {
        _whatsApp.Answers.Enqueue(MetaAnswer.HungUp);

        Assert.Equal(SendingAnswer.Unsure, await SendAsync());

        Assert.Single(_whatsApp.Calls);
    }

    [Fact]
    public async Task No_answer_in_five_seconds_leaves_it_open_and_is_not_repeated()
    {
        _whatsApp.Answers.Enqueue(MetaAnswer.Silence);
        var start = Stopwatch.GetTimestamp();

        Assert.Equal(SendingAnswer.Unsure, await SendAsync());

        Assert.InRange(Stopwatch.GetElapsedTime(start).TotalSeconds, 4.9, 8);
        Assert.Single(_whatsApp.Calls);
    }

    [Fact]
    public async Task The_log_holds_nothing_about_her()
    {
        foreach (var answer in (MetaAnswer[])[
            MetaAnswer.Refuses(MetaAnswer.NoWhatsApp), MetaAnswer.Refuses(MetaAnswer.TooMany, HttpStatusCode.TooManyRequests),
            MetaAnswer.Away, MetaAnswer.HungUp])
        {
            _whatsApp.Answers.Enqueue(answer);
            await SendAsync();
        }

        await SendAsync();

        var lines = _logs.Everything();
        Assert.Equal(4, lines.Count(line => line.StartsWith("WhatsApp ", StringComparison.Ordinal)));
        Assert.All(lines, line => Assert.All(
            (string[])["1012345678", "secret-token", "DK-7F3K9", "1,250", "Undeliverable"],
            secret => Assert.DoesNotContain(secret, line, StringComparison.Ordinal)));
    }

    private Task<SendingAnswer> SendAsync() => _api.Services.GetRequiredService<INotificationSender>().SendAsync(
        Phone, WhatsAppTexts.ForOrder(OrderNotificationType.Placed, "DK-7F3K9", 1250, 100, Language.En), Mark, Token);
}
