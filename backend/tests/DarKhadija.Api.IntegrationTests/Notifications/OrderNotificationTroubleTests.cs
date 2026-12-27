using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Api.IntegrationTests.Notifications;

/// <summary>
/// T014 (016, plan.md, Sending with WhatsApp): what becomes of a message when Meta, a server or the line lets it down. She
/// gets it once, unless both the answer and the report are lost.
/// </summary>
public sealed class OrderNotificationTroubleTests(Backing backing) : IAsyncLifetime
{
    private const string Mobile = "01012345678";

    private static readonly TimeSpan Second = TimeSpan.FromSeconds(1);

    private OrderSetup _shop = null!;
    private Buyer _buyer = null!;
    private int _dress;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private FakeWhatsApp WhatsApp => _shop.Api.WhatsApp;

    private FakeClock Clock => _shop.Api.Clock;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, services: services => services.WithoutOutboxJob());
        (_, _dress) = await _shop.Catalog.StockedAsync(40);
        _buyer = await _shop.BuyerAsync(Mobile);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_lost_answer_waits_for_the_report_and_is_sent_again_only_without_one()
    {
        // The report comes: once is enough.
        await OrderAsync();
        WhatsApp.Answers.Enqueue(MetaAnswer.HungUp);
        await SendAsync();
        Assert.Equal(NotificationState.Sending, (await LastAsync()).State);
        Clock.Advance(TimeSpan.FromMinutes(4));
        await ReportAsync("sent");
        Assert.Equal(NotificationState.Sent, (await LastAsync()).State);
        Clock.Advance(TimeSpan.FromHours(1));
        await SendAsync();
        Assert.Single(WhatsApp.Calls);

        // No report comes, so after ten minutes, and not earlier, it is sent once more.
        await OrderAsync();
        WhatsApp.Answers.Enqueue(MetaAnswer.HungUp);
        await SendAsync();
        Clock.Advance(TimeSpan.FromMinutes(10) - Second);
        Assert.Equal(0, await SendAsync());
        Clock.Advance(Second);
        Assert.Equal(1, await SendAsync());

        Assert.Equal(3, WhatsApp.Calls.Count);
        Assert.Equal(NotificationState.Sent, (await LastAsync()).State);
        Assert.All(await _shop.Api.OutboxAsync(), row => Assert.NotNull(row.ProcessedAt));
    }

    [Fact]
    public async Task A_server_that_dies_while_sending_leaves_it_to_the_report_too()
    {
        await OrderAsync();
        await DieWhileSendingAsync();
        Assert.Equal(NotificationState.Sending, (await LastAsync()).State);

        // Another server gets the row after two minutes, and finds that Meta was asked.
        Clock.Advance(TimeSpan.FromMinutes(2));
        Assert.Equal(1, await SendAsync());
        Clock.Advance(TimeSpan.FromMinutes(8) - Second);
        Assert.Equal(0, await SendAsync());
        Assert.Single(WhatsApp.Calls);
        Clock.Advance(Second);
        Assert.Equal(1, await SendAsync());
        Assert.Equal(2, WhatsApp.Calls.Count);
        Assert.Equal(NotificationState.Sent, (await LastAsync()).State);

        // The same with a report: the second server has nothing left to do.
        await OrderAsync();
        await DieWhileSendingAsync();
        await ReportAsync("delivered");
        Clock.Advance(TimeSpan.FromMinutes(2));
        Assert.Equal(1, await SendAsync());
        Assert.Equal(3, WhatsApp.Calls.Count);
        Assert.Equal(NotificationState.Arrived, (await LastAsync()).State);
    }

    [Fact]
    public async Task Two_servers_send_it_once()
    {
        await _shop.ChangeSettingsAsync(maxOpenOrders: 10);
        for (var count = 0; count < 6; count++)
        {
            await OrderAsync();
        }

        using var first = _shop.Api.NewOutboxJob();
        using var second = _shop.Api.NewOutboxJob();
        await Task.WhenAll(first.ProcessDueAsync(OutboxLane.Prompt, Token), second.ProcessDueAsync(OutboxLane.Prompt, Token));
        Assert.Equal(6, WhatsApp.Taken.Select(message => message.Mark).Distinct().Count());
        Assert.Equal(6, WhatsApp.Calls.Count);

        // One stood still for so long that the other got its row.
        await OrderAsync();
        var looked = 0;
        WhatsApp.Meanwhile = async _ =>
        {
            WhatsApp.Meanwhile = null;
            Clock.Advance(TimeSpan.FromMinutes(3));
            looked = await second.ProcessDueAsync(OutboxLane.Prompt, Token);
        };
        await first.ProcessDueAsync(OutboxLane.Prompt, Token);
        Clock.Advance(TimeSpan.FromHours(1));
        await SendAsync();

        Assert.Equal((1, 7), (looked, WhatsApp.Calls.Count));
        Assert.Equal(NotificationState.Sent, (await LastAsync()).State);
        Assert.All(await _shop.Api.OutboxAsync(), row => Assert.NotNull(row.ProcessedAt));
    }

    [Fact]
    public async Task A_number_without_whatsapp_is_asked_once()
    {
        await OrderAsync();
        WhatsApp.Answers.Enqueue(MetaAnswer.Refuses(MetaAnswer.NoWhatsApp));
        await SendAsync();
        Clock.Advance(TimeSpan.FromDays(1));

        Assert.Equal(0, await SendAsync());

        Assert.Single(WhatsApp.Calls);
        var message = await LastAsync();
        Assert.Equal((NotificationState.Failed, NotificationFailure.NoWhatsApp, MetaAnswer.NoWhatsApp), (message.State, message.Failure, message.FailureCode));
        Assert.Empty(_shop.Logs.Errors());
    }

    [Fact]
    public async Task Refused_for_now_it_is_tried_again_and_given_up_after_a_day()
    {
        await OrderAsync();
        foreach (var answer in (MetaAnswer[])[
            MetaAnswer.Refuses(MetaAnswer.TooMany, HttpStatusCode.TooManyRequests), MetaAnswer.Away, MetaAnswer.Refuses(190, HttpStatusCode.Unauthorized)])
        {
            WhatsApp.Answers.Enqueue(answer);
            await SendAsync();
            Assert.Equal(NotificationState.Waiting, (await LastAsync()).State);
            Clock.Advance(TimeSpan.FromMinutes(5));
        }

        await SendAsync();
        var sent = await LastAsync();
        Assert.Equal((NotificationState.Sent, null, null), (sent.State, sent.Failure, sent.FailureCode));
        Assert.Equal((4, 1), (WhatsApp.Calls.Count, WhatsApp.Taken.Count));

        await OrderAsync();
        WhatsApp.Always = MetaAnswer.Refuses(MetaAnswer.TooMany, HttpStatusCode.TooManyRequests);
        for (var hour = 0; hour <= 25; hour++)
        {
            await SendAsync();
            Clock.Advance(TimeSpan.FromHours(1));
        }

        var given = await LastAsync();
        Assert.Equal((NotificationState.Failed, NotificationFailure.GivenUp, MetaAnswer.TooMany), (given.State, given.Failure, given.FailureCode));
        Assert.NotNull((await _shop.Api.OutboxAsync())[^1].FailedAt);
        Assert.Contains(_shop.Logs.Errors(), line => line.Contains("order.notification", StringComparison.Ordinal) && line.Contains("given up", StringComparison.Ordinal));
    }

    [Fact]
    public async Task What_the_order_has_overtaken_is_not_sent_any_more()
    {
        // Before it was sent.
        var desk = await OrderAsync();
        (await desk.MoveAsync(OrderStatus.Confirmed)).Ok();
        Assert.Equal([NotificationState.Outdated, NotificationState.Waiting], await StatesAsync());
        await SendAsync();
        Assert.Equal(["dk_order_confirmed"], WhatsApp.Taken.Select(message => message.Template));

        // After it had failed: "confirmed" is of no use to her once it was shipped.
        await ReportAsync("failed", MetaAnswer.NoWhatsApp);
        await desk.ReachAsync(OrderStatus.Shipped, from: OrderStatus.Preparing);
        Assert.Equal([NotificationState.Outdated, NotificationState.Outdated, NotificationState.Waiting], await StatesAsync());

        // While nobody knows whether it was sent, the next one goes out at once, and it is not sent a second time.
        WhatsApp.Answers.Enqueue(MetaAnswer.HungUp);
        await SendAsync();
        (await desk.MoveAsync(OrderStatus.Delivered)).Ok();
        Assert.Equal([NotificationState.Sending, NotificationState.Waiting], (await StatesAsync())[^2..]);
        await SendAsync();
        Clock.Advance(TimeSpan.FromMinutes(10));
        await SendAsync();
        Assert.Equal([NotificationState.Outdated, NotificationState.Sent], (await StatesAsync())[^2..]);

        // While it was on its way to a Meta that refused it for now.
        var other = await OrderAsync();
        WhatsApp.Answers.Enqueue(MetaAnswer.Refuses(MetaAnswer.TooMany));
        WhatsApp.Meanwhile = async _ =>
        {
            WhatsApp.Meanwhile = null;
            (await other.MoveAsync(OrderStatus.Confirmed)).Ok();
        };
        await SendAsync();
        Clock.Advance(TimeSpan.FromMinutes(1));
        await SendAsync();
        Assert.Equal([NotificationState.Outdated, NotificationState.Sent], (await StatesAsync())[^2..]);

        Assert.Equal(["dk_order_confirmed", "dk_order_delivered", "dk_order_confirmed"], WhatsApp.Taken.Select(message => message.Template));
        Assert.All(await _shop.Api.OutboxAsync(), row => Assert.NotNull(row.ProcessedAt));
    }

    [Fact]
    public async Task Reports_come_early_late_twice_and_about_an_earlier_try()
    {
        // Faster than Meta's own answer, which then does not turn it back.
        var desk = await OrderAsync();
        WhatsApp.Meanwhile = message => _shop.Api.ReportAsync(message.Mark, "delivered");
        await SendAsync();
        WhatsApp.Meanwhile = null;
        var early = await LastAsync();
        Assert.Equal((NotificationState.Arrived, "wamid.report"), (early.State, early.ProviderId));
        foreach (var status in (string[])["sent", "failed", "delivered", "read"])
        {
            await ReportAsync(status, status is "failed" ? 131000 : null);
        }

        Assert.Equal(NotificationState.Arrived, (await LastAsync()).State);

        // Taken, and refused afterwards, as for most numbers without WhatsApp.
        (await desk.MoveAsync(OrderStatus.Confirmed)).Ok();
        await SendAsync();
        await ReportAsync("sent");
        await ReportAsync("failed", MetaAnswer.NoWhatsApp);
        await ReportAsync("sent");
        var failed = await LastAsync();
        Assert.Equal((NotificationState.Failed, NotificationFailure.NoWhatsApp, MetaAnswer.NoWhatsApp), (failed.State, failed.Failure, failed.FailureCode));
        Assert.NotNull(failed.SentAt);

        // The staff send it again. The first try fails once more, late, and changes nothing about the second.
        (await _shop.Owner.PostAsync($"/orders/{desk.Id}/notifications/Confirmed/resend")).Ok();
        await _shop.Api.ReportAsync($"order:{failed.Id}:1", "failed", 131000);
        Assert.Equal((NotificationState.Waiting, (byte)2), ((await LastAsync()).State, (await LastAsync()).Try));
        await SendAsync();
        Assert.Equal($"order:{failed.Id}:2", WhatsApp.Taken[^1].Mark);
        await _shop.Api.ReportAsync($"order:{failed.Id}:1", "failed", 131000);
        Assert.Equal(NotificationState.Sent, (await LastAsync()).State);
        await ReportAsync("delivered");
        await ReportAsync("delivered");
        Assert.Equal((NotificationState.Arrived, null, null), ((await LastAsync()).State, (await LastAsync()).Failure, (await LastAsync()).FailureCode));
    }

    [Fact]
    public async Task Her_number_and_her_name_are_in_no_log_no_audit_entry_and_no_promise()
    {
        var desk = await OrderAsync();
        foreach (var answer in (MetaAnswer[])[MetaAnswer.Refuses(MetaAnswer.TooMany), MetaAnswer.Away, MetaAnswer.HungUp, MetaAnswer.Refuses(MetaAnswer.NoWhatsApp)])
        {
            WhatsApp.Answers.Enqueue(answer);
            await SendAsync();
            Clock.Advance(TimeSpan.FromMinutes(10));
        }

        Assert.Equal(NotificationState.Failed, (await LastAsync()).State);
        await RenewAsync();
        (await _shop.Owner.PostAsync($"/orders/{desk.Id}/notifications/Placed/resend")).Ok();
        await SendAsync();
        await ReportAsync("failed", 131000);

        string[] secrets = ["1012345678", "Mona", OrderSetup.Street];
        var number = desk.Shown.GetProperty("number").GetString()!;
        foreach (var text in _shop.Logs.Everything().Concat((await _shop.Api.OutboxAsync()).Select(row => row.Payload))
            .Concat((await _shop.Api.AuditAsync()).Select(entry => entry.ChangesJson ?? "")))
        {
            Assert.All(secrets, secret => Assert.DoesNotContain(secret, text, StringComparison.Ordinal));
        }

        Assert.All(await _shop.Api.OutboxAsync(), row => Assert.DoesNotContain(number, row.Payload, StringComparison.Ordinal));
    }

    /// <summary>A new order of hers, as the staff see it.</summary>
    private async Task<OrderDesk> OrderAsync()
    {
        await RenewAsync();
        (await _buyer.Shopper.AddAsync(_dress)).Ok();
        return await OrderDesk.OpenAsync(_shop, await _buyer.OrderAsync(_shop));
    }

    /// <summary>The clock jumps by hours here, and nobody stays signed in for so long.</summary>
    private async Task RenewAsync()
    {
        (await _buyer.Shopper.SendAsync(HttpMethod.Post, "/auth/refresh")).Ok();
        (await _shop.Owner.RefreshAsync()).Ok();
    }

    private Task<int> SendAsync() => _shop.Api.RunOutboxAsync();

    private async Task DieWhileSendingAsync()
    {
        using var server = new CancellationTokenSource();
        using var job = _shop.Api.NewOutboxJob();
        WhatsApp.Answers.Enqueue(MetaAnswer.Silence);
        WhatsApp.Meanwhile = _ => server.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => job.ProcessDueAsync(OutboxLane.Prompt, server.Token));
        WhatsApp.Meanwhile = null;
    }

    /// <summary>Meta reports about the last try of the newest message.</summary>
    private async Task ReportAsync(string status, int? code = null)
    {
        var message = await LastAsync();
        await _shop.Api.ReportAsync($"order:{message.Id}:{message.Try}", status, code);
    }

    private async Task<OrderNotification> LastAsync() => (await _shop.NotificationsAsync())[^1];

    private async Task<NotificationState[]> StatesAsync() => [.. (await _shop.NotificationsAsync()).Select(message => message.State)];
}
