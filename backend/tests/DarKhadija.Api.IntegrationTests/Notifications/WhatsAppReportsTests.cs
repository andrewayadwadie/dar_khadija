using System.Globalization;
using System.Net;
using System.Text;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.WhatsAppReports;

namespace DarKhadija.Api.IntegrationTests.Notifications;

/// <summary>
/// T006 (016, plan.md, Reports): who may call the webhook, and what a call changes. What reports do to a message about an
/// order is in <see cref="OrderNotificationTroubleTests"/>.
/// </summary>
public sealed class WhatsAppReportsTests(Backing backing) : IAsyncLifetime
{
    private const string Challenge = "1158201444";

    private OrderSetup _shop = null!;
    private HttpClient _meta = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private DateTime Now => _shop.Api.Clock.UtcNow;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, services: services => services.WithoutOutboxJob());
        _meta = _shop.Api.CreateShopperClient();
    }

    public async ValueTask DisposeAsync()
    {
        _meta.Dispose();
        await _shop.DisposeAsync();
    }

    [Fact]
    public async Task Metas_check_gets_its_challenge_back_only_with_our_word()
    {
        Assert.Equal((HttpStatusCode.OK, Challenge), await CheckAsync("subscribe", "test"));

        foreach (var (mode, word) in ((string?, string?)[])
            [("subscribe", "guess"), ("subscribe", ""), ("subscribe", null), ("unsubscribe", "test"), (null, "test")])
        {
            var (status, body) = await CheckAsync(mode, word);
            Assert.Equal(HttpStatusCode.Forbidden, status);
            Assert.DoesNotContain(Challenge, body, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task Only_what_meta_signed_is_believed()
    {
        var alert = await AskAsync();
        var body = Call(Report($"alert:{alert}", "sent", Now));
        var changed = Encoding.UTF8.GetBytes(Encoding.UTF8.GetString(body).Replace("sent", "failed", StringComparison.Ordinal));

        foreach (var signature in (string?[])[
            null, "", "sha256=", "sha256=00", $"sha256={new string('z', 64)}", Sign(body, "guess"), Sign(changed),
            Sign(body)["sha256=".Length..], Sign(body).Replace("sha256", "sha1", StringComparison.Ordinal), Sign(body) + "00"])
        {
            Assert.Equal(HttpStatusCode.Unauthorized, await PostAsync(_meta, body, signature));
        }

        Assert.Equal(HttpStatusCode.Unauthorized, await PostAsync(_meta, changed, Sign(body)));
        Assert.Equal(AlertState.Due, await StateAsync(alert));

        Assert.Equal(HttpStatusCode.OK, await PostAsync(_meta, body, Sign(body)));
        Assert.Equal(AlertState.Sent, await StateAsync(alert));
    }

    [Fact]
    public async Task More_than_three_megabytes_are_not_read()
    {
        var alert = await AskAsync();
        var report = Call(Report($"alert:{alert}", "sent", Now));
        var most = Padded(3 * 1024 * 1024);
        var more = Padded((3 * 1024 * 1024) + 1);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, await PostAsync(_meta, more, Sign(more)));
        Assert.Equal(AlertState.Due, await StateAsync(alert));

        Assert.Equal(HttpStatusCode.OK, await PostAsync(_meta, most, Sign(most)));
        Assert.Equal(AlertState.Sent, await StateAsync(alert));

        // Spaces behind it are still JSON.
        byte[] Padded(int length) => [.. report, .. Enumerable.Repeat((byte)' ', length - report.Length)];
    }

    [Fact]
    public async Task What_the_shop_does_not_know_is_answered_with_yes_and_changes_nothing()
    {
        var alert = await AskAsync();
        byte[][] calls =
        [
            Call(Report("order:999999:1", "delivered", Now)),
            Call(Report("alert:999999", "failed", Now, 131026)),
            Call(Report(null, "sent", Now)),
            Call(Report("somebody-elses", "sent", Now)),
            Call(Report("order:1:300", "sent", Now), Report("order:-1:1", "sent", Now), Report("order:1", "sent", Now)),
            Call(Report($"alert:{alert}", "deleted", Now)),
            Call(null, null),
            "{}"u8.ToArray(),
            """{ "object": "whatsapp_business_account", "entry": [{ "changes": [{ "value": { "messages": [{ "text": { "body": "Hi" } }] } }] }] }"""u8.ToArray(),
            "[]"u8.ToArray(),
            "Hello"u8.ToArray(),
            [],
        ];

        foreach (var call in calls)
        {
            Assert.Equal(HttpStatusCode.OK, await PostAsync(_meta, call, Sign(call)));
        }

        Assert.Equal(AlertState.Due, await StateAsync(alert));
        Assert.Empty(_shop.Logs.Errors());
    }

    [Fact]
    public async Task A_thousand_reports_in_one_call_are_all_taken()
    {
        var alert = await AskAsync();
        var call = Call([.. Enumerable.Range(1, 999).Select(id => Report($"order:{1000 + id}:1", "sent", Now)), Report($"alert:{alert}", "sent", Now)]);

        Assert.Equal(HttpStatusCode.OK, await PostAsync(_meta, call, Sign(call)));

        Assert.Equal(AlertState.Sent, await StateAsync(alert));
    }

    [Fact]
    public async Task Reports_about_an_alert_never_lead_backwards()
    {
        var (first, second) = (await AskAsync(), await AskAsync("01198765432"));

        foreach (var status in (string[])["delivered", "sent", "read"])
        {
            await _shop.Api.ReportAsync($"alert:{first}", status);
            Assert.Equal(AlertState.Sent, await StateAsync(first));
        }

        await _shop.Api.ReportAsync($"alert:{second}", "sent");
        await _shop.Api.ReportAsync($"alert:{second}", "failed", MetaAnswer.NoWhatsApp);
        await _shop.Api.ReportAsync($"alert:{second}", "sent");
        Assert.Equal(AlertState.Failed, await StateAsync(second));

        var line = Assert.Single(_shop.Logs.Everything(), line => line.StartsWith("WhatsApp did not deliver", StringComparison.Ordinal));
        Assert.Contains($"alert:{second}", line, StringComparison.Ordinal);
        Assert.Contains("131026", line, StringComparison.Ordinal);
    }

    /// <summary>The measure that 010 left open: how long a code takes. Nobody can tell from it whose it was.</summary>
    [Fact]
    public async Task How_long_a_code_took_is_in_the_log_without_its_number()
    {
        var sent = Now;
        var mark = string.Create(CultureInfo.InvariantCulture, $"code:{new DateTimeOffset(sent).ToUnixTimeMilliseconds()}");

        await _shop.Api.ReportAsync(mark, "sent", at: sent.AddSeconds(1));
        await _shop.Api.ReportAsync(mark, "delivered", at: sent.AddSeconds(4));
        await _shop.Api.ReportAsync(mark, "read", at: sent.AddSeconds(90));
        await _shop.Api.ReportAsync(mark, "failed", MetaAnswer.NoWhatsApp);

        var lines = _shop.Logs.Everything();
        Assert.StartsWith("A code arrived after 4.0 seconds", Assert.Single(lines, line => line.Contains("code arrived", StringComparison.Ordinal)), StringComparison.Ordinal);
        Assert.Contains("131026", Assert.Single(lines, line => line.Contains("did not deliver a code", StringComparison.Ordinal)), StringComparison.Ordinal);
        Assert.DoesNotContain(lines, line => line.Contains(Recipient[2..], StringComparison.Ordinal));
    }

    private async Task<(HttpStatusCode Status, string Body)> CheckAsync(string? mode, string? word)
    {
        var query = string.Join('&', new[] { ("hub.mode", mode), ("hub.verify_token", word), ("hub.challenge", Challenge) }
            .Where(part => part.Item2 is not null).Select(part => $"{part.Item1}={part.Item2}"));
        using var response = await _meta.GetAsync(new Uri($"{Address}?{query}", UriKind.Relative), Token);
        return (response.StatusCode, await response.Content.ReadAsStringAsync(Token));
    }

    /// <summary>An alert whose message is about to go.</summary>
    private async Task<int> AskAsync(string phone = "01012345678")
    {
        var (_, variant) = await _shop.Catalog.StockedAsync(0, $"Dress for {phone}");
        return await _shop.Api.SaveAsync(async db =>
        {
            var alert = BackInStockAlert.Ask(variant, PhoneNumber.CreateEgyptianMobile(phone).Value, Language.Ar, Now);
            db.BackInStockAlerts.Add(alert);
            await db.SaveChangesAsync(Token);
            await db.BackInStockAlerts.Where(row => row.Id == alert.Id)
                .ExecuteUpdateAsync(set => set.SetProperty(row => row.State, AlertState.Due), Token);
            return alert.Id;
        });
    }

    private Task<AlertState> StateAsync(int alert) =>
        _shop.Api.WithDbAsync(db => db.BackInStockAlerts.Where(row => row.Id == alert).Select(row => row.State).SingleAsync(Token));
}
