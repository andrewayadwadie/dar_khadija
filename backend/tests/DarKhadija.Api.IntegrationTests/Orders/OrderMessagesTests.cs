using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T015 (016, US1): what the staff see of the WhatsApp messages about an order, and how they send one again.</summary>
public sealed class OrderMessagesTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;
    private OrderDesk _desk = null!;
    private int _staff;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private DateTime Now => _shop.Api.Clock.UtcNow;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, services: services => services.WithoutOutboxJob());
        _staff = await _shop.Api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1));
        _desk = await OrderDesk.OpenAsync(_shop, await buyer.OrderAsync(_shop), await _shop.Api.SignInAsync("staff@example.com"));
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task The_order_shows_where_each_message_is()
    {
        var placed = Now;
        Assert.Equal([("Placed", "Waiting", placed, null, false)], await ShownAsync());

        _shop.Api.Clock.Advance(TimeSpan.FromSeconds(5));
        await _shop.Api.RunOutboxAsync();
        Assert.Equal([("Placed", "Sent", Now, null, false)], await ShownAsync());
        _shop.Api.Clock.Advance(TimeSpan.FromSeconds(5));
        await ReportAsync("delivered");
        var arrived = Now;
        Assert.Equal([("Placed", "Arrived", arrived, null, false)], await ShownAsync());

        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await _desk.MoveAsync(OrderStatus.Confirmed)).Ok();
        Assert.Equal(2, _desk.Shown.GetProperty("notifications").GetArrayLength()); // A change answers with them too.
        await _shop.Api.RunOutboxAsync();
        await ReportAsync("failed", MetaAnswer.NoWhatsApp);
        Assert.Equal([("Placed", "Arrived", arrived, null, false), ("Confirmed", "Failed", Now, "NoWhatsApp", true)], await ShownAsync());

        await _desk.ReachAsync(OrderStatus.Shipped, from: OrderStatus.Preparing);
        Assert.Equal(("Confirmed", "Outdated", Now, null, false), (await ShownAsync())[1]); // Of no use to her any more.
        await _shop.Api.RunOutboxAsync();
        await ReportAsync("failed", 131000);
        Assert.Equal(("Shipped", "Failed", Now, "Refused", true), (await ShownAsync())[2]);
    }

    /// <summary>As every order from before 016.</summary>
    [Fact]
    public async Task An_order_without_messages_shows_none()
    {
        await _shop.Api.WithDbAsync(db => db.OrderNotifications.ExecuteDeleteAsync(Token));

        Assert.Empty(await ShownAsync());
        (await ResendAsync("Placed")).Refused(HttpStatusCode.NotFound, "NOTIFICATION_NOT_FOUND");
    }

    [Fact]
    public async Task Order_staff_send_a_failed_one_again_and_the_audit_log_knows_who()
    {
        await _shop.Api.RunOutboxAsync();
        (await ResendAsync("Placed")).Refused(HttpStatusCode.Conflict, "NOTIFICATION_NOT_FAILED");
        await ReportAsync("failed", MetaAnswer.NoWhatsApp);

        var answer = (await ResendAsync("Placed")).Ok();

        var shown = Assert.Single(answer.Json.GetProperty("notifications").EnumerateArray());
        Assert.Equal(("Waiting", JsonValueKind.Null, false), (
            shown.GetProperty("state").GetString(), shown.GetProperty("failure").ValueKind, shown.GetProperty("canResend").GetBoolean()));
        Assert.Equal(_desk.Version, answer.Json.GetProperty("version").GetString()); // The order itself did not change.
        var entry = Assert.Single(await _shop.Api.AuditAsync(AuditActions.OrderMessageResent));
        Assert.Equal(("Order", $"{_desk.Id}", _staff, AuditCategory.Change), (entry.EntityType, entry.EntityId, entry.AdminUserId, entry.Category));
        Assert.Equal("""{"type":{"new":"Placed"}}""", entry.ChangesJson);

        (await ResendAsync("Placed")).Refused(HttpStatusCode.Conflict, "NOTIFICATION_NOT_FAILED"); // The second click.
        await _shop.Api.RunOutboxAsync();
        await ReportAsync("delivered");
        Assert.Equal("Arrived", Assert.Single(await ShownAsync()).State);
        Assert.Equal(2, _shop.Api.WhatsApp.Taken.Count);
        Assert.Single(await _shop.Api.AuditAsync(AuditActions.OrderMessageResent));
    }

    [Fact]
    public async Task Two_colleagues_send_it_again_once()
    {
        await _shop.Api.RunOutboxAsync();
        await ReportAsync("failed", MetaAnswer.NoWhatsApp);

        var answers = await Task.WhenAll(ResendAsync("Placed"), ResendAsync("Placed", _shop.Owner));

        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], answers.Select(answer => answer.Status).Order());
        await _shop.Api.RunOutboxAsync();
        Assert.Equal(["1", "2"], _shop.Api.WhatsApp.Taken.Select(message => message.Mark!.Split(':')[^1]));
    }

    [Fact]
    public async Task What_the_order_does_not_have_or_need_any_more_is_not_sent()
    {
        foreach (var type in (string[])["Confirmed", "Preparing", "placed", "1", "x"])
        {
            (await ResendAsync(type)).Refused(HttpStatusCode.NotFound, "NOTIFICATION_NOT_FOUND");
        }

        (await _shop.Owner.PostAsync("/orders/999999/notifications/Placed/resend")).Refused(HttpStatusCode.NotFound, "ORDER_NOT_FOUND");

        (await _desk.MoveAsync(OrderStatus.Confirmed)).Ok();
        (await ResendAsync("Placed")).Refused(HttpStatusCode.Conflict, "NOTIFICATION_OUTDATED");

        // Her account is gone, and with it the number.
        await _desk.ReachAsync(OrderStatus.Delivered, from: OrderStatus.Preparing);
        await _shop.Api.RunOutboxAsync();
        await ReportAsync("failed", MetaAnswer.NoWhatsApp);
        await _shop.EraseAsync(_desk.Shown.GetProperty("number").GetString()!);
        Assert.Equal(("Failed", false), (await ShownAsync())[^1] is var last ? (last.State, last.CanResend) : default);
        (await ResendAsync("Delivered")).Refused(HttpStatusCode.Conflict, "NOTIFICATION_OUTDATED");
        Assert.Empty(await _shop.Api.AuditAsync(AuditActions.OrderMessageResent));
        Assert.Equal(NotificationState.Failed, (await _shop.NotificationsAsync())[^1].State);
    }

    private Task<Answer> ResendAsync(string type, Browser? admin = null) => _desk.ResendAsync(type, admin);

    private async Task ReportAsync(string status, int? code = null)
    {
        var message = (await _shop.NotificationsAsync())[^1];
        await _shop.Api.ReportAsync($"order:{message.Id}:{message.Try}", status, code);
    }

    private async Task<(string? Type, string? State, DateTime At, string? Failure, bool CanResend)[]> ShownAsync()
    {
        (await _desk.ReadAsync()).Ok();
        return [.. _desk.Shown.GetProperty("notifications").EnumerateArray().Select(row => (
            row.GetProperty("type").GetString(), row.GetProperty("state").GetString(), row.GetProperty("at").GetDateTime(),
            row.GetProperty("failure").GetString(), row.GetProperty("canResend").GetBoolean()))];
    }
}
