using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.ValueObjects;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Notifications;

/// <summary>T008 (016, plan.md, Data): what the two tables keep and refuse.</summary>
public sealed class NotificationTablesTests(Backing backing) : IAsyncLifetime
{
    private static readonly PhoneNumber Phone = PhoneNumber.CreateEgyptianMobile("01012345678").Value;

    private OrderSetup _shop = null!;
    private int _variant;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private DateTime Now => _shop.Api.Clock.UtcNow;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, services: services => services.WithoutOutboxJob());
        (_, _variant) = await _shop.Catalog.StockedAsync(5);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_message_comes_back_as_it_was_saved()
    {
        var order = await OrderAsync();

        await AddAsync(OrderNotification.For(order, OrderNotificationType.Shipped, Now));

        var row = await _shop.Api.WithDbAsync(db =>
            db.OrderNotifications.AsNoTracking().SingleAsync(found => found.Type == OrderNotificationType.Shipped, Token));
        Assert.Equal((order, (byte)1, NotificationState.Waiting, Now, Now), (row.OrderId, row.Try, row.State, row.StateAt, row.CreatedAt));
        Assert.Equal((null, null, null, null), (row.SentAt, row.ProviderId, row.Failure, row.FailureCode));
    }

    [Fact]
    public async Task A_step_of_an_order_has_one_message()
    {
        var order = await OrderAsync();
        await AddAsync(OrderNotification.For(order, OrderNotificationType.Shipped, Now));
        await AddAsync(OrderNotification.For(order, OrderNotificationType.Delivered, Now));

        var refused = await Assert.ThrowsAsync<DbUpdateException>(
            () => AddAsync(OrderNotification.For(order, OrderNotificationType.Shipped, Now)));

        Assert.Contains("IX_OrderNotifications_OrderId_Type", refused.InnerException!.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Half_a_change_is_refused()
    {
        await AddAsync(OrderNotification.For(await OrderAsync(), OrderNotificationType.Shipped, Now));

        foreach (var (change, constraint) in ((string, string)[])
        [
            ("State = 5", "CK_OrderNotifications_Failure"), ("Failure = 1", "CK_OrderNotifications_Failure"),
            ("State = 3", "CK_OrderNotifications_Sent"), ("State = 4", "CK_OrderNotifications_Sent"),
        ])
        {
            var refused = await Assert.ThrowsAsync<SqlException>(() => ExecuteAsync($"UPDATE OrderNotifications SET {change}"));
            Assert.Contains(constraint, refused.Message, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task An_alert_comes_back_as_it_was_saved()
    {
        await AddAsync(BackInStockAlert.Ask(_variant, Phone, Language.En, Now));

        var row = await _shop.Api.WithDbAsync(db => db.BackInStockAlerts.AsNoTracking().SingleAsync(Token));
        Assert.Equal((_variant, Phone, Language.En, AlertState.Open), (row.VariantId, row.Phone, row.Locale, row.State));
        Assert.Equal((Now, Now, null), (row.AskedAt, row.StateAt, row.ProviderId));
    }

    [Fact]
    public async Task A_number_waits_for_a_size_once()
    {
        await AddAsync(BackInStockAlert.Ask(_variant, Phone, Language.En, Now));
        foreach (var state in BackInStockAlert.WaitingStates)
        {
            await SetStateAsync(state);
            var refused = await Assert.ThrowsAsync<DbUpdateException>(
                () => AddAsync(BackInStockAlert.Ask(_variant, Phone, Language.Ar, Now)));
            Assert.Contains("IX_BackInStockAlerts_VariantId_Phone", refused.InnerException!.Message, StringComparison.Ordinal);
        }

        // Another number waits beside it, and an alert that has ended is no obstacle.
        await AddAsync(BackInStockAlert.Ask(_variant, PhoneNumber.CreateEgyptianMobile("01198765432").Value, Language.Ar, Now));
        foreach (var state in (AlertState[])[AlertState.Sent, AlertState.Failed])
        {
            await SetStateAsync(state);
            await AddAsync(BackInStockAlert.Ask(_variant, Phone, Language.Ar, Now));
        }
    }

    [Fact]
    public async Task Rows_of_the_outbox_keep_their_lane()
    {
        await _shop.Api.PromiseAsync(new Flyer(1));

        Assert.Equal(OutboxLane.Bulk, (await _shop.Api.OutboxAsync())[^1].Lane);
    }

    private async Task<int> OrderAsync()
    {
        var buyer = await _shop.BuyerAsync("01012345678", (_variant, 1));
        await buyer.OrderAsync(_shop);
        return Assert.Single(await _shop.OrdersAsync()).Id;
    }

    private Task<int> AddAsync(object row) => _shop.Api.SaveAsync(db =>
    {
        db.Add(row);
        return db.SaveChangesAsync(Token);
    });

    /// <summary>Of every alert there is.</summary>
    private Task<int> SetStateAsync(AlertState state) => _shop.Api.WithDbAsync(db =>
        db.BackInStockAlerts.ExecuteUpdateAsync(set => set.SetProperty(row => row.State, state), Token));

    private Task<int> ExecuteAsync(string sql) => _shop.Api.WithDbAsync(db => db.Database.ExecuteSqlRawAsync(sql, Token));

    private sealed record Flyer(int Id) : IOutboxEvent
    {
        public static string Type => "test.flyer";

        public static OutboxLane Lane => OutboxLane.Bulk;
    }
}
