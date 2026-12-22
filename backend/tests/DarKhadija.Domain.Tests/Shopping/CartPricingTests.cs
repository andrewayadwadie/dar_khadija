using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Shopping;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;

namespace DarKhadija.Domain.Tests.Shopping;

/// <summary>T020: what a bag costs now, from her lines and what the shop sells (009, FR-004).</summary>
public sealed class CartPricingTests
{
    private const int Threshold = 5;

    private static readonly DateTime Noon = new(2026, 12, 22, 12, 0, 0, DateTimeKind.Utc);

    private static CartOffer Offer(int stock, decimal price, bool shown = true, bool active = true)
    {
        var product = Draft();
        product.SetVariants(new Dictionary<int, string>(), new Dictionary<int, string>(), [new VariantRow(null, null, null, stock, active)], 7);
        return new CartOffer(product.Variants[0], price, shown);
    }

    private static CartLine Line(int variantId, int quantity, int minute = 0) => new(variantId, quantity, 1, Noon.AddMinutes(minute));

    private static PricedCart Price(IReadOnlyList<CartLine> lines, params (int VariantId, CartOffer Offer)[] offers) =>
        CartPricing.Price(lines, offers.ToDictionary(item => item.VariantId, item => item.Offer), Threshold);

    [Fact]
    public void Lines_and_the_subtotal_use_current_prices()
    {
        var cart = Price([Line(1, 2), Line(2, 3)], (1, Offer(20, 1200)), (2, Offer(20, 99.50m)));

        Assert.Equal([(1, 1200m, 2400m), (2, 99.50m, 298.50m)],
            cart.Lines.OrderBy(line => line.VariantId).Select(line => (line.VariantId, line.UnitPrice, line.LineTotal)));
        Assert.Equal((2698.50m, 5), (cart.Subtotal, cart.ItemsCount));
    }

    [Fact]
    public void The_newest_line_comes_first()
    {
        var cart = Price(
            [Line(1, 1, minute: 1), Line(2, 1, minute: 3), Line(3, 1, minute: 2)],
            (1, Offer(20, 10)), (2, Offer(20, 10)), (3, Offer(20, 10)));

        Assert.Equal([2, 3, 1], cart.Lines.Select(line => line.VariantId));
    }

    [Theory]
    [InlineData(3, 3)] // Low: the shop already says how many are left.
    [InlineData(5, 10)]
    [InlineData(7, 10)] // Not low, so the end of the stepper does not tell.
    [InlineData(40, 10)]
    public void The_stepper_ends_at_the_low_stock_count_or_ten(int stock, int end) =>
        Assert.Equal(end, Assert.Single(Price([Line(1, 1)], (1, Offer(stock, 10))).Lines).MaxQuantity);

    [Theory]
    [InlineData(1, 2, 1)]
    [InlineData(7, 9, 7)]
    [InlineData(7, 7, 7)]
    public void Only_the_pieces_that_can_be_bought_are_counted(int stock, int wanted, int quantity)
    {
        var cart = Price([Line(1, wanted)], (1, Offer(stock, 100)));

        Assert.Equal((quantity, quantity * 100m, quantity), (cart.Lines[0].Quantity, cart.Subtotal, cart.ItemsCount));
    }

    [Fact]
    public void A_line_that_cannot_be_bought_leaves_the_subtotal_but_not_the_bag()
    {
        var cart = Price(
            [Line(1, 1), Line(2, 2), Line(3, 3), Line(4, 4), Line(5, 5)],
            (1, Offer(20, 100)), (2, Offer(0, 100)), (3, Offer(20, 100, shown: false)), (4, Offer(20, 100, active: false)));

        Assert.Equal([1], cart.Lines.Where(line => line.IsAvailable).Select(line => line.VariantId));
        Assert.All(cart.Lines.Where(line => !line.IsAvailable), line => Assert.Equal((line.VariantId, 0, 0m), (line.Quantity, line.MaxQuantity, line.LineTotal)));
        Assert.Equal((100m, 15), (cart.Subtotal, cart.ItemsCount));
    }

    [Fact]
    public void An_empty_bag_costs_nothing()
    {
        var cart = Price([]);

        Assert.Empty(cart.Lines);
        Assert.Equal((0m, 0), (cart.Subtotal, cart.ItemsCount));
    }
}
