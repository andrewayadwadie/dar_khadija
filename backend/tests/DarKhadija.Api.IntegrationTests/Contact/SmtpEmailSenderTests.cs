using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.ValueObjects;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T007 (014): emails as a real mail server gets them, and what the API needs to start.</summary>
public sealed class SmtpEmailSenderTests(Mailpit mailpit) : IClassFixture<Mailpit>
{
    private const string Subject = "رسالة جديدة من الموقع: شكوى، منى المصري 🌸";

    private readonly LogCapture _logs = new();

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task An_email_arrives_with_both_parts_and_can_be_recognised()
    {
        await using var api = mailpit.NewApi(_logs);

        Assert.True((await SendAsync(api)).IsSuccess);
        Assert.True((await SendAsync(api)).IsSuccess); // As after a server that died before it noted the first.

        var all = await mailpit.ReadAsync("messages");
        Assert.Equal(2, all.GetProperty("messages").GetArrayLength());
        var id = all.GetProperty("messages")[0].GetProperty("ID").GetString();
        var email = await mailpit.ReadAsync($"message/{id}");
        Assert.Equal(Subject, email.GetProperty("Subject").GetString());
        Assert.Equal(("Dar Khadija", "shop@example.com"),
            (email.GetProperty("From").GetProperty("Name").GetString(), email.GetProperty("From").GetProperty("Address").GetString()));
        Assert.Equal("brand@example.com", email.GetProperty("To")[0].GetProperty("Address").GetString());
        Assert.Contains("<p>مرحباً</p>", email.GetProperty("HTML").GetString(), StringComparison.Ordinal);
        Assert.Contains("مرحباً بالنص", email.GetProperty("Text").GetString(), StringComparison.Ordinal);

        var headers = await mailpit.ReadAsync($"message/{id}/headers");
        Assert.Equal("<contact-message-42@example.com>", headers.GetProperty("Message-Id")[0].GetString());
        Assert.Equal("auto-generated", headers.GetProperty("Auto-Submitted")[0].GetString());
        Assert.False(headers.TryGetProperty("Reply-To", out _));
        Assert.All(all.GetProperty("messages").EnumerateArray(), row =>
            Assert.Equal("contact-message-42@example.com", row.GetProperty("MessageID").GetString()));
    }

    [Fact]
    public async Task A_server_that_refuses_is_a_failure_without_the_address_in_the_log()
    {
        await using var api = mailpit.NewApi(_logs);

        var refused = await SendAsync(api, "somebody@elsewhere.test");

        Assert.Equal("EMAIL_NOT_SENT", refused.Error.Code);
        AssertLogged("SmtpCommandException", "550");
    }

    [Fact]
    public async Task A_server_that_is_not_there_is_a_failure_without_the_address_in_the_log()
    {
        await using var api = mailpit.NewApi(_logs, port: 1);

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
}
