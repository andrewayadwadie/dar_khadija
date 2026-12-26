using System.Net.Http.Json;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.ValueObjects;
using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T007 (014): emails as a real mail server gets them, and what the API needs to start.</summary>
public sealed class SmtpEmailSenderTests : IAsyncLifetime
{
    private const string Subject = "رسالة جديدة من الموقع: شكوى، منى المصري 🌸";

    /// <summary>It refuses everybody outside example.com, as a real one refuses a mailbox that does not exist.</summary>
    private readonly IContainer _mailpit = new ContainerBuilder("axllent/mailpit:v1.35")
        .WithEnvironment("MP_DISABLE_VERSION_CHECK", "true")
        .WithEnvironment("MP_SMTP_ALLOWED_RECIPIENTS", @"@example\.com$")
        .WithPortBinding(1025, assignRandomHostPort: true)
        .WithPortBinding(8025, assignRandomHostPort: true)
        .WithWaitStrategy(Wait.ForUnixContainer().UntilHttpRequestIsSucceeded(request => request.ForPort(8025).ForPath("/readyz")))
        .Build();

    private readonly LogCapture _logs = new();

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => await _mailpit.StartAsync(Token);

    public ValueTask DisposeAsync() => _mailpit.DisposeAsync();

    [Fact]
    public async Task An_email_arrives_with_both_parts_and_can_be_recognised()
    {
        await using var api = Development(_mailpit.GetMappedPublicPort(1025));

        Assert.True((await SendAsync(api)).IsSuccess);
        Assert.True((await SendAsync(api)).IsSuccess); // As after a server that died before it noted the first.

        using var mailbox = new HttpClient { BaseAddress = new Uri($"http://{_mailpit.Hostname}:{_mailpit.GetMappedPublicPort(8025)}") };
        var all = await mailbox.GetFromJsonAsync<JsonElement>("/api/v1/messages", Token);
        Assert.Equal(2, all.GetProperty("messages").GetArrayLength());
        var id = all.GetProperty("messages")[0].GetProperty("ID").GetString();
        var email = await mailbox.GetFromJsonAsync<JsonElement>($"/api/v1/message/{id}", Token);
        Assert.Equal(Subject, email.GetProperty("Subject").GetString());
        Assert.Equal(("Dar Khadija", "shop@example.com"),
            (email.GetProperty("From").GetProperty("Name").GetString(), email.GetProperty("From").GetProperty("Address").GetString()));
        Assert.Equal("brand@example.com", email.GetProperty("To")[0].GetProperty("Address").GetString());
        Assert.Contains("<p>مرحباً</p>", email.GetProperty("HTML").GetString(), StringComparison.Ordinal);
        Assert.Contains("مرحباً بالنص", email.GetProperty("Text").GetString(), StringComparison.Ordinal);

        var headers = await mailbox.GetFromJsonAsync<JsonElement>($"/api/v1/message/{id}/headers", Token);
        Assert.Equal("<contact-message-42@example.com>", headers.GetProperty("Message-Id")[0].GetString());
        Assert.Equal("auto-generated", headers.GetProperty("Auto-Submitted")[0].GetString());
        Assert.False(headers.TryGetProperty("Reply-To", out _));
        Assert.All(all.GetProperty("messages").EnumerateArray(), row =>
            Assert.Equal("contact-message-42@example.com", row.GetProperty("MessageID").GetString()));
    }

    [Fact]
    public async Task A_server_that_refuses_is_a_failure_without_the_address_in_the_log()
    {
        await using var api = Development(_mailpit.GetMappedPublicPort(1025));

        var refused = await SendAsync(api, "somebody@elsewhere.test");

        Assert.Equal("EMAIL_NOT_SENT", refused.Error.Code);
        AssertLogged("SmtpCommandException", "550");
    }

    [Fact]
    public async Task A_server_that_is_not_there_is_a_failure_without_the_address_in_the_log()
    {
        await using var api = Development(1);

        var refused = await SendAsync(api, "somebody@elsewhere.test");

        Assert.Equal("EMAIL_NOT_SENT", refused.Error.Code);
        AssertLogged("SocketException");
    }

    [Theory]
    [InlineData("Email:Host", "")]
    [InlineData("Email:Port", "0")]
    [InlineData("Email:Port", "70000")]
    [InlineData("Email:Security", "")]
    [InlineData("Email:Security", "None")]
    [InlineData("Email:Security", "Sometimes")]
    [InlineData("Email:UserName", "")]
    [InlineData("Email:Password", "")]
    [InlineData("Email:From", "")]
    [InlineData("Email:From", "Dar Khadija")]
    [InlineData("Dashboard:Address", "")]
    [InlineData("Dashboard:Address", "dashboard.example.com")]
    [InlineData("Dashboard:Address", "http://dashboard.example.com")]
    public async Task Outside_development_the_api_does_not_start_with_a_bad_setting(string name, string value)
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
        {
            EnvironmentName = Environments.Production,
            Settings = new Dictionary<string, string> { [name] = value },
        };

        var failure = Assert.Throws<InvalidOperationException>(() => api.Server);

        Assert.Contains(name, failure.Message, StringComparison.Ordinal);
        Assert.DoesNotContain("Sometimes", failure.Message, StringComparison.Ordinal);
    }

    private static Task<Domain.Common.Result<Unit>> SendAsync(ApiFactory api, string to = "brand@example.com") =>
        api.Services.GetRequiredService<IEmailSender>().SendAsync(
            new EmailMessage(EmailAddress.Create(to).Value, Subject, "<p>مرحباً</p>", "مرحباً بالنص", "contact-message-42"), Token);

    private void AssertLogged(params string[] words)
    {
        var line = Assert.Single(_logs.Everything(), line => line.Contains("email", StringComparison.OrdinalIgnoreCase));
        Assert.All(words, word => Assert.Contains(word, line, StringComparison.Ordinal));
        Assert.DoesNotContain(_logs.Everything(), entry => entry.Contains("elsewhere.test", StringComparison.OrdinalIgnoreCase));
    }

    private ApiFactory Development(int port) => new(Backing.DeadSql, Backing.DeadRedis)
    {
        Settings = new Dictionary<string, string>
        {
            ["Email:Host"] = _mailpit.Hostname,
            ["Email:Port"] = port.ToString(System.Globalization.CultureInfo.InvariantCulture),
            ["Email:Security"] = "None",
            ["Email:UserName"] = "",
            ["Email:Password"] = "",
            ["Email:From"] = "Dar Khadija <shop@example.com>",
        },
        TestServices = services =>
        {
            services.WithoutOutboxJob().AddSingleton<ILogEventSink>(_logs);

            // Migrations and seeds have nothing to do with it, and there is no database.
            services.Remove(services.Single(service => service.ServiceType == typeof(IHostedService)
                && service.ImplementationType?.Name == "DatabaseInitializer"));
        },
    };
}
