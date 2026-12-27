using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T030 (015, US2, FR-003, FR-009, SC-005): blocking a customer and letting her in again.</summary>
public sealed class BlockCustomerTests(Backing backing) : IAsyncLifetime
{
    private const string Reason = "Six parcels came back unopened";

    private OrderSetup _shop = null!;
    private int _product;
    private int _dress;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        (_product, _dress) = await _shop.Catalog.StockedAsync(20);
    }

    public async ValueTask DisposeAsync()
    {
        Assert.DoesNotContain(_shop.Logs.Everything(), line => line.Contains("parcels", StringComparison.OrdinalIgnoreCase));
        await _shop.DisposeAsync();
    }

    [Fact]
    public async Task Her_sessions_on_every_device_end_at_once_and_stay_ended()
    {
        var phone = await _shop.SignedInAsync();
        var laptop = new Shopper(_shop.Api, "10.1.0.2");
        await laptop.SignInAsync(_shop.Api, _shop.Messages);
        var other = await _shop.SignedInAsync("01112345678", "10.1.0.3");
        var id = await IdAsync();

        var blocked = (await BlockAsync(id)).Ok();

        var block = blocked.Json.GetProperty("block");
        Assert.Equal((Reason, $"Name of {AdminApi.OwnerEmail}", _shop.Api.Clock.UtcNow), (
            block.GetProperty("reason").GetString(), block.GetProperty("by").GetString(), block.GetProperty("at").GetDateTime()));
        Assert.Equal("True", (await _shop.Owner.GetAsync($"/customers/{id}")).Ok().Text("isBlocked"));
        foreach (var device in new[] { phone, laptop })
        {
            (await device.ProfileAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        }

        (await other.ProfileAsync()).Ok();
        (await phone.RenewAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");

        var unblocked = (await _shop.Owner.PostAsync($"/customers/{id}/unblock")).Ok();

        Assert.Equal(JsonValueKind.Null, unblocked.Json.GetProperty("block").ValueKind);
        (await laptop.RenewAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        var again = new Shopper(_shop.Api, "10.1.0.4");
        await again.SignInAsync(_shop.Api, _shop.Messages);
        (await again.ProfileAsync()).Ok();
    }

    [Fact]
    public async Task A_correct_code_does_not_let_her_in_and_she_never_reads_why()
    {
        await _shop.SignedInAsync();
        (await BlockAsync(await IdAsync())).Ok();
        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var shopper = new Shopper(_shop.Api, "10.1.0.2");
        var challenge = (await shopper.SendCodeAsync()).Ok().Text("challengeId");

        var refused = await shopper.VerifyAsync(challenge, _shop.Messages.Code);

        refused.Refused(HttpStatusCode.Forbidden, "CUSTOMER_BLOCKED");
        Assert.DoesNotContain("parcels", refused.Body, StringComparison.OrdinalIgnoreCase);
        Assert.Empty(shopper.SessionCookies);
    }

    [Fact]
    public async Task Her_orders_her_review_and_her_bag_stay()
    {
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (_dress, 1));
        var number = await buyer.OrderAsync(_shop);
        (await buyer.Shopper.RateAsync(_product, 5, "Soft and warm")).Ok();
        (await buyer.Shopper.AddAsync(_dress, 2)).Ok();
        var id = await IdAsync();

        (await BlockAsync(id)).Ok();

        var order = Assert.Single(await _shop.OrdersAsync());
        Assert.Equal((number, OrderStatus.Pending), (order.Number, order.Status));
        Assert.Equal(19, await _shop.StockAsync(_dress));
        Assert.Equal("1", (await _shop.Owner.GetAsync($"/customers/{id}")).Ok().Text("openOrders"));
        Assert.Equal(1, (await _shop.Owner.GetAsync($"/reviews?customerId={id}")).Ok().Json.GetProperty("total").GetInt32());

        // Her open order still goes its way, and the bag waits for her.
        await (await OrderDesk.OpenAsync(_shop, number)).ReachAsync(OrderStatus.Shipped);
        (await _shop.Owner.PostAsync($"/customers/{id}/unblock")).Ok();
        var again = new Shopper(_shop.Api, "10.1.0.2");
        await again.SignInAsync(_shop.Api, _shop.Messages);
        Assert.Equal([(_dress, 2)], await again.CartAsync());
    }

    [Fact]
    public async Task An_order_that_waits_for_the_block_is_refused()
    {
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (_dress, 1));
        var seen = await buyer.SeenAsync(_shop.Cairo);
        var id = await IdAsync();

        var (blocked, placed) = await InTurnAsync(id, () => BlockAsync(id), () => buyer.PlaceAsync(seen));

        blocked.Ok();
        placed.Refused(HttpStatusCode.Forbidden, "CUSTOMER_BLOCKED");
        Assert.Empty(await _shop.OrdersAsync());
        Assert.Equal(20, await _shop.StockAsync(_dress));
    }

    [Fact]
    public async Task An_order_that_was_first_is_kept()
    {
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (_dress, 1));
        var seen = await buyer.SeenAsync(_shop.Cairo);
        var id = await IdAsync();

        var (placed, blocked) = await InTurnAsync(id, () => buyer.PlaceAsync(seen), () => BlockAsync(id));

        placed.Created();
        blocked.Ok();
        Assert.Single(await _shop.OrdersAsync());
        (await buyer.Shopper.ProfileAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
    }

    [Fact]
    public async Task Of_two_admins_at_once_the_second_learns_that_it_is_done()
    {
        await _shop.SignedInAsync();
        await _shop.Api.AddAdminAsync("manager@example.com", AdminRole.Manager);
        var manager = await _shop.Api.SignInAsync("manager@example.com");
        var id = await IdAsync();

        var (first, second) = await InTurnAsync(id, () => BlockAsync(id), () => BlockAsync(id, manager, "Another reason"));

        first.Ok();
        second.Refused(HttpStatusCode.Conflict, "CUSTOMER_BLOCK_CHANGED");
        Assert.Equal(Reason, (await _shop.Owner.GetAsync($"/customers/{id}/details")).Ok().Json.GetProperty("block").GetProperty("reason").GetString());

        (first, second) = await InTurnAsync(
            id, () => manager.PostAsync($"/customers/{id}/unblock"), () => _shop.Owner.PostAsync($"/customers/{id}/unblock"));
        first.Ok();
        second.Refused(HttpStatusCode.Conflict, "CUSTOMER_BLOCK_CHANGED");
    }

    [Fact]
    public async Task Each_change_leaves_one_entry_with_her_id_and_nothing_else_of_her()
    {
        await _shop.SignedInAsync();
        var id = await IdAsync();

        (await BlockAsync(id)).Ok();
        (await BlockAsync(id)).Refused(HttpStatusCode.Conflict, "CUSTOMER_BLOCK_CHANGED");
        (await _shop.Owner.PostAsync($"/customers/{id}/unblock")).Ok();
        (await _shop.Owner.PostAsync($"/customers/{id}/unblock")).Refused(HttpStatusCode.Conflict, "CUSTOMER_BLOCK_CHANGED");

        var entries = (await _shop.Api.AuditAsync()).Where(entry => entry.EntityType == "Customer").OrderBy(entry => entry.Id).ToList();
        Assert.Equal(["CustomerBlocked", "CustomerUnblocked"], entries.Select(entry => entry.Action));
        Assert.All(entries, entry =>
        {
            Assert.Equal($"{id}", entry.EntityId);
            Assert.NotNull(entry.AdminUserId);
            Assert.Null(entry.ChangesJson);
        });
    }

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData("ab")]
    public async Task It_needs_a_reason(string? reason)
    {
        var shopper = await _shop.SignedInAsync();

        (await BlockAsync(await IdAsync(), reason: reason)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await shopper.ProfileAsync()).Ok();
    }

    [Fact]
    public async Task Only_an_owner_or_manager_may_and_only_somebody_who_is_there()
    {
        var shopper = await _shop.SignedInAsync();
        await _shop.Api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        var staff = await _shop.Api.SignInAsync("staff@example.com");
        var id = await IdAsync();

        (await BlockAsync(id, staff)).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await staff.PostAsync($"/customers/{id}/unblock")).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await shopper.ProfileAsync()).Ok();

        (await BlockAsync(999)).Refused(HttpStatusCode.NotFound, "CUSTOMER_NOT_FOUND");
        await _shop.Api.SaveAsync(async db =>
        {
            (await db.Customers.SingleAsync(Token)).Delete(_shop.Api.Clock.UtcNow);
            return await db.SaveChangesAsync(Token);
        });
        (await BlockAsync(id)).Refused(HttpStatusCode.NotFound, "CUSTOMER_NOT_FOUND");
        (await _shop.Owner.PostAsync($"/customers/{id}/unblock")).Refused(HttpStatusCode.NotFound, "CUSTOMER_NOT_FOUND");
    }

    private Task<Answer> BlockAsync(int id, Browser? admin = null, string? reason = Reason) =>
        (admin ?? _shop.Owner).PostAsync($"/customers/{id}/block", new { reason });

    private Task<int> IdAsync() => _shop.Api.WithDbAsync(async db =>
        (await db.Customers.AsNoTracking().ToListAsync(Token)).Single(customer => customer.Phone?.Value == "+201012345678").Id);

    /// <summary>Holds her row until both wait for it, the first in front. The database lets them on in this order.</summary>
    private async Task<(Answer First, Answer Second)> InTurnAsync(int id, Func<Task<Answer>> first, Func<Task<Answer>> second)
    {
        Task<Answer>? one = null;
        Task<Answer>? two = null;
        await _shop.Api.SaveAsync(async db =>
        {
            await db.Database.ExecuteSqlAsync($"SELECT Id FROM Customers WITH (UPDLOCK, ROWLOCK) WHERE Id = {id}", Token);
            one = Task.Run(first, Token);
            await Eventually.TrueAsync(async () => await RowWaits.CountAsync(db) == 1, TimeSpan.FromSeconds(30));
            two = Task.Run(second, Token);
            await Eventually.TrueAsync(async () => await RowWaits.CountAsync(db) == 2, TimeSpan.FromSeconds(30));
            return true;
        });
        return (await one!, await two!);
    }
}
