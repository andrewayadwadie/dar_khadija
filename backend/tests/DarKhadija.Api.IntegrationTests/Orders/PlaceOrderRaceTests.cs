using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T015 (011, US1, FR-005, FR-011a, SC-002): orders that arrive at the same moment.</summary>
public sealed class PlaceOrderRaceTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    public async ValueTask InitializeAsync() => _shop = await OrderSetup.StartAsync(backing);

    public async ValueTask DisposeAsync()
    {
        await _shop.AssertStockEqualsMovementsAsync();
        await _shop.DisposeAsync();
    }

    [Fact]
    public async Task Twenty_customers_for_five_pieces_give_five_orders()
    {
        var (_, variant) = await _shop.Catalog.StockedAsync(5);
        var buyers = await BuyersAsync(20, (variant, 1));

        var answers = await AtOnceAsync(buyers.Select(buyer => (buyer, Guid.NewGuid())));

        Assert.Equal(5, answers.Count(answer => answer.Status == HttpStatusCode.Created));
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.Created),
            answer => answer.Refused(HttpStatusCode.Conflict, "OUT_OF_STOCK"));
        Assert.Equal(0, await _shop.StockAsync(variant));
        var orders = await _shop.OrdersAsync();
        Assert.Equal((5, 5), (orders.Count, orders.Sum(order => order.Items.Sum(item => item.Quantity))));
    }

    [Fact]
    public async Task A_double_tap_makes_one_order()
    {
        var (_, variant) = await _shop.Catalog.StockedAsync(20);
        var buyer = Assert.Single(await BuyersAsync(1, (variant, 1)));

        var key = Guid.NewGuid();
        var answers = await AtOnceAsync(Enumerable.Repeat((buyer, key), 4));

        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.Created], answers.Select(answer => answer.Status).Order());
        Assert.Single(answers.Select(answer => answer.Body).Distinct());
        Assert.Single(await _shop.OrdersAsync());
        Assert.Equal(19, await _shop.StockAsync(variant));
    }

    [Fact]
    public async Task Two_orders_at_once_cannot_pass_the_limit_together()
    {
        // Each has another key, so only taking turns can stop the later ones.
        var (_, variant) = await _shop.Catalog.StockedAsync(20);
        await _shop.ChangeSettingsAsync(maxOpenOrders: 1);
        var buyer = Assert.Single(await BuyersAsync(1, (variant, 1)));

        var answers = await AtOnceAsync([(buyer, Guid.NewGuid()), (buyer, Guid.NewGuid()), (buyer, Guid.NewGuid())]);

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.Created);
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.Created),
            answer => answer.Refused(HttpStatusCode.Conflict, "TOO_MANY_OPEN_ORDERS"));
        Assert.Equal(OrderStatus.Pending, Assert.Single(await _shop.OrdersAsync()).Status);
    }

    [Fact]
    public async Task Bags_with_the_same_products_in_opposite_order_both_become_orders()
    {
        var (_, first) = await _shop.Catalog.StockedAsync(30, "First dress");
        var (_, second) = await _shop.Catalog.StockedAsync(30, "Second dress");
        var buyers = await BuyersAsync(6, (first, 1), (second, 1));
        buyers.AddRange(await BuyersAsync(6, (second, 1), (first, 1)));

        var answers = await AtOnceAsync(buyers.Select(buyer => (buyer, Guid.NewGuid())));

        Assert.All(answers, answer => answer.Created());
        Assert.Equal((18, 18), (await _shop.StockAsync(first), await _shop.StockAsync(second)));
    }

    private int _phones;

    private async Task<List<Buyer>> BuyersAsync(int count, params (int Variant, int Quantity)[] bag)
    {
        List<Buyer> buyers = [];
        for (var index = 0; index < count; index++)
        {
            buyers.Add(await _shop.BuyerAsync($"010{++_phones:00000000}", bag));
        }

        return buyers;
    }

    /// <summary>Each has read her quote. Then all of them confirm together.</summary>
    private async Task<Answer[]> AtOnceAsync(IEnumerable<(Buyer Buyer, Guid Key)> tries)
    {
        List<Func<Task<Answer>>> calls = [];
        foreach (var (buyer, key) in tries)
        {
            var seen = await buyer.SeenAsync(_shop.Cairo);
            calls.Add(() => buyer.ConfirmAsync(seen, key));
        }

        return await Task.WhenAll(calls.Select(call => Task.Run(call)));
    }
}
