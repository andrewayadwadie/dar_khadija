using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Notifications;

/// <summary>T013 (016, FR-001): which changes of an order she is told about, what the message says and where it goes.</summary>
public sealed class OrderNotificationTests(Backing backing) : IAsyncLifetime
{
    private const string Mobile = "01012345678";

    private const string Mona = "201012345678";

    private OrderSetup _shop = null!;

    /// <summary>40 pieces at 600.</summary>
    private int _dress;

    /// <summary>40 pieces at 600.</summary>
    private int _scarf;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private FakeWhatsApp WhatsApp => _shop.Api.WhatsApp;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, services: services => services.WithoutOutboxJob());
        (var dress, _dress) = await _shop.Catalog.StockedAsync(40);
        (var scarf, _scarf) = await _shop.Catalog.StockedAsync(40, "Silk scarf");
        await _shop.SetPriceAsync(dress, 600);
        await _shop.SetPriceAsync(scarf, 600);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Each_of_the_five_changes_sends_one_message_and_no_other_change_does()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress, 1), (_scarf, 1));
        var seen = await buyer.SeenAsync(_shop.Cairo);
        var key = Guid.NewGuid();
        var delivered = (await buyer.PlaceAsync(seen, key)).Created().Text("orderNumber")!;
        Assert.Equal(delivered, (await buyer.PlaceAsync(seen, key)).Ok().Text("orderNumber")); // The same click twice.
        await SendAsync();
        Assert.Equal(["dk_order_placed"], About(delivered));

        var desk = await OrderDesk.OpenAsync(_shop, delivered);
        (await desk.NoteAsync("Call before noon")).Ok();
        (await desk.CorrectAsync(_shop.TypedAddress(_shop.Giza), seenTotal: 1270)).Ok();
        (await desk.MoveAsync(OrderStatus.Confirmed)).Ok();
        await SendAsync();
        (await desk.MoveAsync(OrderStatus.Preparing)).Ok();
        await SendAsync();
        Assert.Equal(["dk_order_placed", "dk_order_confirmed"], About(delivered));

        (await desk.MoveAsync(OrderStatus.Shipped)).Ok();
        await SendAsync();
        (await desk.MoveAsync(OrderStatus.Delivered)).Ok();
        await SendAsync();
        (await desk.ReturnAsync([(await desk.ItemAsync(_shop, _scarf), true)])).Ok();
        (await desk.ReturnAsync([(await desk.ItemAsync(_shop, _dress), true)])).Ok();
        Assert.Equal("Returned", desk.Status);

        // A return at the door makes it Delivered, but the courier has just told her that.
        var door = await OrderAsync(buyer, (_dress, 1), (_scarf, 1));
        await SendAsync();
        var atTheDoor = await OrderDesk.OpenAsync(_shop, door);
        await atTheDoor.ReachAsync(OrderStatus.Shipped);
        await SendAsync();
        (await atTheDoor.ReturnAsync([(await atTheDoor.ItemAsync(_shop, _scarf), true)])).Ok();
        Assert.Equal("Delivered", atTheDoor.Status);

        var byShop = await OrderAsync(buyer, (_dress, 1));
        await SendAsync();
        (await (await OrderDesk.OpenAsync(_shop, byShop)).MoveAsync(OrderStatus.Cancelled, CancelReason.OutOfStock)).Ok();
        var byHer = await OrderAsync(buyer, (_dress, 1));
        await SendAsync();
        (await buyer.Shopper.SendAsync(HttpMethod.Post, $"/me/orders/{byHer}/cancel?lang=en", new { reason = "ChangedMind" })).Ok();
        await SendAsync();
        _shop.Api.Clock.Advance(TimeSpan.FromDays(2));
        await SendAsync();

        Assert.Equal(["dk_order_placed", "dk_order_confirmed", "dk_order_shipped", "dk_order_delivered"], About(delivered));
        Assert.Equal(["dk_order_placed", "dk_order_shipped"], About(door)); // It was shipped before "confirmed" went out.
        Assert.Equal(["dk_order_placed", "dk_order_cancelled"], About(byShop));
        Assert.Equal(["dk_order_placed", "dk_order_cancelled"], About(byHer));
        Assert.All(WhatsApp.Taken, message => Assert.Equal((Mona, "en"), (message.To, message.Language)));
        Assert.All(await _shop.Api.OutboxAsync(), row => Assert.Equal((1, true), (row.Attempts, row.ProcessedAt is not null)));
        Assert.All(await _shop.NotificationsAsync(), message => Assert.Equal(
            message.State is NotificationState.Sent, message is { ProviderId: not null, SentAt: not null }));
    }

    [Fact]
    public async Task A_change_that_is_not_saved_tells_nobody()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress, 1));
        var seen = await buyer.SeenAsync(_shop.Cairo);
        await _shop.ChangeSettingsAsync(fee: 60);
        Assert.Equal(HttpStatusCode.Conflict, (await buyer.PlaceAsync(seen)).Status);
        Assert.Empty(await _shop.NotificationsAsync());
        Assert.Empty(await _shop.Api.OutboxAsync());

        var number = await buyer.OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        Assert.Equal(HttpStatusCode.Conflict, (await desk.MoveAsync(OrderStatus.Delivered)).Status);

        // It was already written when something after it failed.
        await using (var scope = _shop.Api.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var refused = await db.ExecuteInTransactionAsync<int>(
                async token =>
                {
                    var order = await db.Orders.SingleAsync(token);
                    Assert.True(order.ChangeStatus(OrderStatus.Confirmed, OrderActor.Admin(1), _shop.Api.Clock.UtcNow).IsSuccess);
                    await scope.ServiceProvider.GetRequiredService<OrderNotices>().AddAsync(order, token);
                    Assert.True(await db.SaveChangesAsync(token) > 0);
                    return new Error("TOO_LATE", "Refused after saving.", ErrorType.Conflict);
                },
                Token);
            Assert.True(refused.IsFailure);
        }

        var message = Assert.Single(await _shop.NotificationsAsync());
        Assert.Equal((OrderNotificationType.Placed, NotificationState.Waiting), (message.Type, message.State));
        Assert.Equal("""{"orderId":1,"step":1,"try":1}""", Assert.Single(await _shop.Api.OutboxAsync()).Payload); // Ids only.
        await SendAsync();
        Assert.Equal(["dk_order_placed"], About(number));
    }

    [Theory]
    [InlineData("en", CouponType.Percentage, 20, "1,010 EGP", "240 EGP")]
    [InlineData("ar", CouponType.Percentage, 20, "١٬٠١٠ ج.م", "٢٤٠ ج.م")]
    [InlineData("en", CouponType.FreeShipping, null, "1,200 EGP", "50 EGP")]
    public async Task The_first_one_says_what_she_pays_and_saves_as_her_order_does_in_its_language(
        string language, CouponType type, int? value, string amount, string discount)
    {
        await _shop.Api.SaveCouponAsync(_shop.Api.Terms() with { Type = type, Value = value }, "EID20");
        var buyer = await _shop.BuyerAsync(Mobile, (_dress, 1), (_scarf, 1));
        (await buyer.Shopper.ApplyCouponAsync("EID20")).Ok();
        var number = (await buyer.PlaceAsync(await buyer.SeenAsync(_shop.Cairo), lang: language)).Created().Text("orderNumber")!;

        await SendAsync();

        var message = Assert.Single(WhatsApp.Taken);
        Assert.Equal(("dk_order_placed_coupon", language, number), (message.Template, message.Language, message.Button));
        Assert.Equal([number, amount, discount], message.Values);
        var hers = (await buyer.Shopper.SendAsync(HttpMethod.Get, $"/me/orders/{number}?lang=en")).Ok().Json;
        Assert.Equal(type is CouponType.FreeShipping ? 1200 : 1010, hers.GetProperty("amountToCollect").GetDecimal());
    }

    /// <summary>Who gets the parcel may know nothing of the order.</summary>
    [Fact]
    public async Task It_goes_to_the_number_of_her_account_of_this_moment_and_not_to_the_recipient()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress, 1));
        var number = (await buyer.PlaceAsync(
            await buyer.SeenAsync(_shop.Cairo), recipient: new { name = "Her sister", phone = "01111111111" })).Created().Text("orderNumber")!;
        await SendAsync();
        var change = (await buyer.Shopper.SendAsync(HttpMethod.Post, "/me/phone/code", new { newPhone = "01198765432" })).Ok();
        (await buyer.Shopper.SendAsync(
            HttpMethod.Post, "/me/phone", new { challengeId = change.Text("challengeId"), code = _shop.Messages.Code })).Ok();
        (await (await OrderDesk.OpenAsync(_shop, number)).MoveAsync(OrderStatus.Confirmed)).Ok();
        await SendAsync();

        Assert.Equal([Mona, "201198765432"], WhatsApp.Taken.Select(message => message.To));
        Assert.Equal(["1", "1"], WhatsApp.Taken.Select(message => message.Mark!.Split(':')[^1]));
    }

    [Fact]
    public async Task A_blocked_customer_still_hears_of_her_parcel_and_a_deleted_one_does_not()
    {
        var buyer = await _shop.BuyerAsync(Mobile, (_dress, 1));
        var number = await buyer.OrderAsync(_shop);
        var desk = await OrderDesk.OpenAsync(_shop, number);
        await desk.ReachAsync(OrderStatus.Shipped);
        var customer = desk.Shown.GetProperty("customer").GetProperty("id").GetInt32();
        (await _shop.Owner.PostAsync($"/customers/{customer}/block", new { reason = "She refuses every parcel" })).Ok();
        await SendAsync();
        Assert.Equal(["dk_order_shipped"], About(number));

        (await desk.MoveAsync(OrderStatus.Delivered)).Ok();
        await _shop.EraseAsync(number);
        await SendAsync();

        Assert.Equal(["dk_order_shipped"], About(number));
        Assert.Equal((OrderNotificationType.Delivered, NotificationState.Outdated), Last(await _shop.NotificationsAsync()));
        Assert.All(await _shop.Api.OutboxAsync(), row => Assert.NotNull(row.ProcessedAt));
        Assert.Empty(_shop.Logs.Errors());
    }

    private static (OrderNotificationType Type, NotificationState State) Last(List<OrderNotification> messages) =>
        (messages[^1].Type, messages[^1].State);

    /// <summary>The templates of the messages that WhatsApp took about this order, in their order.</summary>
    private IEnumerable<string> About(string number) =>
        WhatsApp.Taken.Where(message => message.Button == number && message.Values[0] == number).Select(message => message.Template);

    private Task<int> SendAsync() => _shop.Api.RunOutboxAsync();

    private async Task<string> OrderAsync(Buyer buyer, params (int Variant, int Quantity)[] bag)
    {
        foreach (var (variant, quantity) in bag)
        {
            (await buyer.Shopper.AddAsync(variant, quantity)).Ok();
        }

        return await buyer.OrderAsync(_shop);
    }
}
