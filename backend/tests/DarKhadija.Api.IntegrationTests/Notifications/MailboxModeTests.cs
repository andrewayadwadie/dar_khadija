using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Notifications;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Notifications;

/// <summary>016, FR-012: a shop on its real server, but without an account at Meta. How the email arrives is in <see cref="MailboxSenderTests"/>.</summary>
public sealed class MailboxModeTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeEmailSender _emails = new();
    private OrderSetup _shop = null!;

    public async ValueTask InitializeAsync() => _shop = await OrderSetup.StartAsync(
        backing,
        new() { ["WhatsApp:Mode"] = "Mailbox", ["WhatsApp:Mailbox"] = "whatsapp@example.com" },
        services => services.WithoutOutboxJob().AddSingleton<IEmailSender>(_emails));

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_message_about_an_order_is_an_email_to_the_shop_and_counts_as_sent()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(4);
        var buyer = await _shop.BuyerAsync("01012345678", (dress, 1));
        var number = await buyer.OrderAsync(_shop);
        _emails.Fails = true;
        await _shop.Api.RunOutboxAsync();
        Assert.Equal(NotificationState.Waiting, Assert.Single(await _shop.NotificationsAsync()).State); // Nothing was sent, so it is safe to try again.
        _emails.Fails = false;
        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(1));

        await _shop.Api.RunOutboxAsync();

        var email = Assert.Single(_emails.Sent);
        Assert.Equal("whatsapp@example.com", email.To.Value);
        Assert.All(
            (string[])["+201012345678", "dk_order_placed", number, $"https://shop.example.com/en/account/orders/{number}"],
            piece => Assert.Contains(piece, email.Text, StringComparison.Ordinal));
        var message = Assert.Single(await _shop.NotificationsAsync());
        Assert.Equal((NotificationState.Sent, null), (message.State, message.ProviderId));
        Assert.Empty(_shop.Api.WhatsApp.Calls);
    }

    /// <summary>Nobody has the secret, so a call can only be somebody else's.</summary>
    [Fact]
    public async Task Nobodys_reports_are_believed()
    {
        var body = WhatsAppReports.Call(WhatsAppReports.Report("order:1:1", "delivered", _shop.Api.Clock.UtcNow));
        using var client = _shop.Api.CreateShopperClient();

        foreach (var signature in (string[])[WhatsAppReports.Sign(body), WhatsAppReports.Sign(body, "")])
        {
            Assert.Equal(System.Net.HttpStatusCode.Unauthorized, await WhatsAppReports.PostAsync(client, body, signature));
        }
    }
}
