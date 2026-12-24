using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T034 (012, US3, FR-013, SC-003): orders with a coupon that arrive at the same moment.</summary>
public sealed class CouponRaceTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    /// <summary>60 pieces at 1200, so the pieces never run out here.</summary>
    private int _dress;

    private int _phones;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private CouponTerms Terms => _shop.Api.Terms();

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        (_, _dress) = await _shop.Catalog.StockedAsync(60);
    }

    public async ValueTask DisposeAsync()
    {
        await _shop.AssertStockEqualsMovementsAsync();
        await _shop.DisposeAsync();
    }

    [Fact]
    public async Task Twenty_customers_for_the_last_use_give_one_order_with_the_discount()
    {
        await _shop.Api.SaveCouponAsync(Terms with { UsageLimit = 1 }, "EID20");

        var answers = await AtOnceAsync(await BuyersAsync(20, "EID20", (_dress, 1)));

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.Created);
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.Created),
            answer => answer.Refused(HttpStatusCode.Conflict, "COUPON_USED_UP"));
        var order = Assert.Single(await _shop.OrdersAsync());
        Assert.Equal((240m, "EID20"), (order.Discount, order.CouponCode));
        Assert.Equal(59, await _shop.StockAsync(_dress));
    }

    [Fact]
    public async Task Bags_with_different_products_share_the_limit_too()
    {
        // They do not wait for each other's pieces, so only the coupon's own row makes them take turns.
        var coupon = await _shop.Api.SaveCouponAsync(Terms with { UsageLimit = 3 }, "EID20");
        List<Buyer> buyers = [];
        for (var product = 0; product < 8; product++)
        {
            var (_, variant) = await _shop.Catalog.StockedAsync(5, $"Dress number {product}");
            buyers.AddRange(await BuyersAsync(1, "EID20", (variant, 1)));
        }

        // Every order arrives at the coupon before the first of them may go on.
        Task<Answer[]>? all = null;
        await _shop.Api.SaveAsync(async db =>
        {
            await db.Database.ExecuteSqlAsync($"SELECT Id FROM Coupons WITH (UPDLOCK, ROWLOCK) WHERE Id = {coupon}", Token);
            all = AtOnceAsync(buyers);
            await Eventually.TrueAsync(async () => await WaitingAsync(db) == buyers.Count, TimeSpan.FromSeconds(30));
            return true;
        });
        var answers = await all!;

        Assert.Equal(3, answers.Count(answer => answer.Status == HttpStatusCode.Created));
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.Created),
            answer => answer.Refused(HttpStatusCode.Conflict, "COUPON_USED_UP"));
        Assert.All(await _shop.OrdersAsync(), order => Assert.Equal(240, order.Discount));
    }

    [Fact]
    public async Task One_code_of_a_batch_gives_one_order()
    {
        var batch = Coupon.CreateBatch(Terms, "RMD", 5, _shop.Api.Clock.UtcNow).Value;
        var code = batch.Codes[0].Code;
        await _shop.Api.SaveCouponAsync(batch);

        var answers = await AtOnceAsync(await BuyersAsync(6, code, (_dress, 1)));

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.Created);
        Assert.Equal(code, Assert.Single(await _shop.OrdersAsync()).CouponCode);
    }

    [Fact]
    public async Task Her_two_orders_at_once_use_it_once()
    {
        await _shop.Api.SaveCouponAsync(Terms with { PerCustomerLimit = 1 }, "EID20");
        var buyer = Assert.Single(await BuyersAsync(1, "EID20", (_dress, 1)));
        var seen = await buyer.SeenAsync(_shop.Cairo);

        // On one device she confirms, on the other one she fills her bag again as fast as she can.
        var answers = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => Task.Run(
            async () =>
            {
                await buyer.Shopper.AddAtLeastAsync(_dress);
                await buyer.Shopper.ApplyCouponAsync("EID20");
                return await buyer.ConfirmAsync(seen);
            }, Token)));

        Assert.Contains(answers, answer => answer.Status == HttpStatusCode.Created);
        Assert.Single(await _shop.OrdersAsync(), order => order.CouponId is not null);
    }

    [Theory]
    [InlineData("UPDATE Coupons SET IsActive = 0")]
    [InlineData("UPDATE Coupons SET Code = 'EID25'; UPDATE CouponCodes SET Code = 'EID25'")] // No order names it yet.
    public async Task An_admin_who_changes_the_coupon_meanwhile_comes_first(string change)
    {
        await _shop.Api.SaveCouponAsync(Terms, "EID20");
        var buyer = Assert.Single(await BuyersAsync(1, "EID20", (_dress, 1)));
        var (seen, key) = (await buyer.SeenAsync(_shop.Cairo), Guid.NewGuid());
        var before = await _shop.StateAsync(buyer.Shopper);

        // Saved while her order is on its way and waits for the coupon.
        Task<Answer>? late = null;
        await _shop.Api.SaveAsync(async db =>
        {
            await db.Database.ExecuteSqlRawAsync(change, Token);
            late = Task.Run(() => buyer.PlaceAsync(seen, key), Token);
            await Eventually.TrueAsync(async () => await WaitingAsync(db) == 1, TimeSpan.FromSeconds(30));
            return true;
        });

        (await late!).Refused(HttpStatusCode.Conflict, "COUPON_INVALID");
        Assert.Equal(before, await _shop.StateAsync(buyer.Shopper));
        (await buyer.PlaceAsync(await buyer.SeenAsync(_shop.Cairo), key)).Created();
        Assert.Equal((null, 1250m), (Assert.Single(await _shop.OrdersAsync()).CouponId, (await _shop.OrdersAsync())[0].Total));
    }

    [Fact]
    public async Task Bags_with_the_same_products_in_opposite_order_never_block_each_other_for_good()
    {
        await _shop.Api.SaveCouponAsync(Terms, "EID20");
        var (_, scarf) = await _shop.Catalog.StockedAsync(30, "Silk scarf");
        List<Buyer> buyers = [
            .. await BuyersAsync(5, "EID20", (_dress, 1), (scarf, 1)), .. await BuyersAsync(5, "EID20", (scarf, 1), (_dress, 1))];

        var answers = await AtOnceAsync(buyers);

        Assert.All(answers, answer => answer.Created());
        Assert.Equal((50, 20), (await _shop.StockAsync(_dress), await _shop.StockAsync(scarf)));
        Assert.Equal(10, (await _shop.OrdersAsync()).Count(order => order is { Discount: 480, Status: OrderStatus.Pending }));
    }

    private async Task<List<Buyer>> BuyersAsync(int count, string code, params (int Variant, int Quantity)[] bag)
    {
        List<Buyer> buyers = [];
        for (var index = 0; index < count; index++)
        {
            var buyer = await _shop.BuyerAsync($"010{++_phones:00000000}", bag);
            (await buyer.Shopper.ApplyCouponAsync(code)).Ok();
            buyers.Add(buyer);
        }

        return buyers;
    }

    /// <summary>Each has seen the discount. Then all of them confirm together.</summary>
    private async Task<Answer[]> AtOnceAsync(IReadOnlyCollection<Buyer> buyers)
    {
        List<Func<Task<Answer>>> calls = [];
        foreach (var buyer in buyers)
        {
            var seen = await buyer.SeenAsync(_shop.Cairo);
            calls.Add(() => buyer.ConfirmAsync(seen));
        }

        return await Task.WhenAll(calls.Select(call => Task.Run(call)));
    }

    /// <summary>How many requests to this database wait for a row that another one holds.</summary>
    private static Task<int> WaitingAsync(AppDbContext db) => db.Database.SqlQuery<int>(
        $"SELECT COUNT(*) AS Value FROM sys.dm_exec_requests WHERE blocking_session_id <> 0 AND database_id = DB_ID()").SingleAsync(Token);
}
