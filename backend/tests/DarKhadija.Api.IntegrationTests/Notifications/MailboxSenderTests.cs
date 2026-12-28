using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.WhatsApp;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Notifications;

/// <summary>T005 (016, FR-012): until the shop has an account at Meta, its messages arrive in its own mailbox.</summary>
public sealed class MailboxSenderTests(Mailpit mailpit) : IClassFixture<Mailpit>, IAsyncLifetime
{
    private static readonly PhoneNumber Phone = PhoneNumber.CreateEgyptianMobile("01012345678").Value;

    private readonly LogCapture _logs = new();
    private ApiFactory _api = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public ValueTask InitializeAsync()
    {
        _api = mailpit.NewApi(_logs);
        return ValueTask.CompletedTask;
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Theory]
    [InlineData(Language.Ar, "ar", "وصلنا طلبكِ رقم DK-7F3K9 في دار خديجة.", "افتحي الطلب", "لا نقرأ الردود هنا.")]
    [InlineData(Language.En, "en", "We received your order DK-7F3K9 at Dar Khadija.", "Open order", "We don’t read replies here.")]
    public async Task A_message_arrives_as_an_email_with_everything_she_would_get(
        Language language, string segment, string text, string button, string closing)
    {
        var mark = MessageMark.ForOrder(language == Language.Ar ? 1 : 2, 1);

        var answer = await SendAsync(_api, language, mark);

        Assert.Equal(SendingAnswer.Taken(null), answer);
        var email = await mailpit.EmailAsync($"whatsapp-order-{mark.Id}-1");
        Assert.Equal("whatsapp@example.com", email.GetProperty("To")[0].GetProperty("Address").GetString());
        Assert.Equal("بدلاً من واتساب: وصلنا الطلب", email.GetProperty("Subject").GetString());
        var link = $"http://localhost:3000/{segment}/account/orders/DK-7F3K9";
        foreach (var part in (string[])["Text", "HTML"])
        {
            var body = email.GetProperty(part).GetString()!;
            Assert.All(
                (string[])["+201012345678", "dk_order_placed", text, button, closing, link],
                piece => Assert.Contains(piece, body, StringComparison.Ordinal));
        }

        Assert.Contains($"href=\"{link}\"", email.GetProperty("HTML").GetString(), StringComparison.Ordinal);
    }

    /// <summary>In development codes stay on the console, so this asks the sender of the real server.</summary>
    [Fact]
    public async Task A_code_arrives_too_and_so_does_the_word_to_the_old_number()
    {
        var sender = ActivatorUtilities.CreateInstance<MailboxSender>(_api.Services);

        Assert.True((await sender.SendCodeAsync(Phone, "482913", Language.Ar, Token)).IsSuccess);
        Assert.True((await sender.SendPhoneChangedAsync(Phone, Language.En, Token)).IsSuccess);

        var code = await FindAsync("بدلاً من واتساب: رمز التحقق");
        Assert.Contains("482913", code.GetProperty("Text").GetString(), StringComparison.Ordinal);
        Assert.Contains("+201012345678", code.GetProperty("Text").GetString(), StringComparison.Ordinal);
        var alert = await FindAsync("بدلاً من واتساب: تغيّر رقم الحساب");
        Assert.Contains(WhatsAppTexts.PhoneChangedEn, alert.GetProperty("Text").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_mail_server_that_is_away_took_nothing_and_the_log_names_nobody()
    {
        await using var api = mailpit.NewApi(_logs, port: 1);
        var sender = ActivatorUtilities.CreateInstance<MailboxSender>(api.Services);

        Assert.Equal(SendingAnswer.NotReached, await SendAsync(api, Language.Ar, MessageMark.ForOrder(3, 1)));
        Assert.Equal("OTP_PROVIDER_FAILED", (await sender.SendCodeAsync(Phone, "482913", Language.Ar, Token)).Error.Code);

        Assert.NotEmpty(_logs.Errors());
        Assert.All(_logs.Everything(), line => Assert.All(
            (string[])["1012345678", "482913", "DK-7F3K9", "whatsapp@example.com"],
            secret => Assert.DoesNotContain(secret, line, StringComparison.Ordinal)));
    }

    private static Task<SendingAnswer> SendAsync(ApiFactory api, Language language, MessageMark mark) =>
        api.Services.GetRequiredService<INotificationSender>().SendAsync(
            Phone, WhatsAppTexts.ForOrder(OrderNotificationType.Placed, "DK-7F3K9", 1250, 0, language), mark, Token);

    private async Task<JsonElement> FindAsync(string subject)
    {
        var all = (await mailpit.ReadAsync("messages")).GetProperty("messages").EnumerateArray();
        return await mailpit.ReadAsync($"message/{all.Single(email => email.GetProperty("Subject").GetString() == subject).GetProperty("ID").GetString()}");
    }
}
