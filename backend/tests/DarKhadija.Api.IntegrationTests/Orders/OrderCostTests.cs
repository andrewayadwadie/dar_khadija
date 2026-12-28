using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T007 (015): each new line keeps what its product cost the shop, and nobody reads it yet (FR-008).</summary>
public sealed class OrderCostTests(Backing backing) : IAsyncLifetime
{
    private const decimal Cost = 431.27m;

    private OrderSetup _shop = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync() => _shop = await OrderSetup.StartAsync(backing);

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_line_keeps_the_cost_price_of_the_moment_it_was_ordered()
    {
        var (dress, scarf, number) = await OrderAsync();

        await SetCostAsync(dress.Product, 500);
        await SetCostAsync(scarf.Product, 90);

        Assert.Equal([(dress.Variant, Cost), (scarf.Variant, null)], await CostsAsync());

        // It is the shop's and not hers, so it stays when she deletes her account.
        await _shop.MoveAsync(number, OrderStatus.Cancelled, CancelReason.NoAnswer);
        await _shop.EraseAsync(number);
        Assert.Equal([(dress.Variant, Cost), (scarf.Variant, null)], await CostsAsync());
    }

    [Fact]
    public async Task No_answer_file_or_audit_entry_about_the_order_has_it()
    {
        var (dress, _, number) = await OrderAsync();
        var desk = await OrderDesk.OpenAsync(_shop, number);
        (await desk.MoveAsync(OrderStatus.Confirmed)).Ok();
        (await desk.NoteAsync("Call first")).Ok();
        var line = await desk.ItemAsync(_shop, dress.Variant);
        (await desk.MoveAsync(OrderStatus.Preparing)).Ok();
        (await desk.MoveAsync(OrderStatus.Shipped)).Ok();
        (await desk.ReturnAsync([(line, true)])).Ok();

        string[] texts =
        [
            (await _shop.Owner.GetAsync($"/orders/{desk.Id}")).Ok().Body,
            (await _shop.Owner.GetAsync($"/orders/{desk.Id}/print")).Ok().Body,
            (await _shop.Owner.PostAsync("/orders/search", new { })).Ok().Body,
            (await _shop.Owner.PostAsync("/orders/export", new { })).Ok().Body,
            (await _hers!.SendAsync(HttpMethod.Get, $"/me/orders/{number}?lang=en")).Ok().Body,
            (await _hers.SendAsync(HttpMethod.Get, "/me/orders?lang=en")).Ok().Body,
            .. (await Api.AuditAsync()).Where(entry => entry.EntityType.StartsWith("Order", StringComparison.Ordinal)).Select(entry => entry.ChangesJson ?? ""),
        ];

        Assert.True(texts.Length > 8);
        Assert.All(texts, text =>
        {
            // With its piastres: the random name of a picture's file or a time can hold "431" as well.
            Assert.DoesNotContain("431.27", text, StringComparison.Ordinal);
            Assert.DoesNotContain("cost", text, StringComparison.OrdinalIgnoreCase);
        });
    }

    private Shopper? _hers;

    /// <summary>One product has a cost price and the other has none.</summary>
    private async Task<((int Product, int Variant) Dress, (int Product, int Variant) Scarf, string Number)> OrderAsync()
    {
        var dress = await _shop.Catalog.StockedAsync(8);
        var scarf = await _shop.Catalog.StockedAsync(8, "Silk scarf");
        await SetCostAsync(dress.Product, Cost);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress.Variant, 2), (scarf.Variant, 1));
        _hers = buyer.Shopper;
        return (dress, scarf, await buyer.OrderAsync(_shop));
    }

    private Task<int> SetCostAsync(int product, decimal cost) => Api.WithDbAsync(db =>
        db.Database.ExecuteSqlAsync($"UPDATE Products SET CostPrice = {cost} WHERE Id = {product}", Token));

    private Task<List<(int, decimal?)>> CostsAsync() => Api.WithDbAsync(async db =>
        (await db.OrderItems.AsNoTracking().OrderBy(item => item.VariantId).Select(item => new { item.VariantId, item.CostPrice }).ToListAsync(Token))
        .ConvertAll(item => (item.VariantId, item.CostPrice)));
}
