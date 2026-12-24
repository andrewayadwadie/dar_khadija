using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Shopping;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;

namespace DarKhadija.Domain.Tests.Shopping;

/// <summary>T020, T037: what a bag costs now, and what it says has changed (009, FR-004).</summary>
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

    private static CartLine Line(int variantId, int quantity, int minute = 0, decimal seen = 1) =>
        new(variantId, quantity, seen, Noon.AddMinutes(minute));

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
    public void Only_a_line_that_can_be_bought_says_what_a_coupon_asks()
    {
        var dress = new LineProduct(7, 20, 2, IsOnSale: true);

        var cart = Price([Line(1, 1), Line(2, 1)], (1, Offer(5, 100) with { Product = dress }), (2, Offer(0, 100) with { Product = dress }));

        Assert.Equal([(1, dress), (2, null)],
            cart.Lines.OrderBy(line => line.VariantId).Select(line => (line.VariantId, line.Product)));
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
    public void A_line_that_is_as_she_left_it_says_nothing()
    {
        var line = Assert.Single(Price([Line(1, 2, seen: 100)], (1, Offer(2, 100))).Lines);

        Assert.Empty(line.Warnings);
        Assert.Equal((null, null), (line.PreviousUnitPrice, line.PreviousQuantity));
    }

    [Theory]
    [InlineData(1200, 1100)]
    [InlineData(1100, 1200)]
    public void A_price_that_went_up_or_down_is_said_with_the_one_she_saw(int seen, int now)
    {
        var line = Assert.Single(Price([Line(1, 2, seen: seen)], (1, Offer(20, now))).Lines);

        Assert.Equal([CartWarning.PriceChanged], line.Warnings);
        Assert.Equal((now, seen, 2m * now), (line.UnitPrice, line.PreviousUnitPrice, line.LineTotal));
        Assert.Null(line.PreviousQuantity);
    }

    [Theory]
    [InlineData(1, 2)]
    [InlineData(7, 9)] // Not low: the one place where such a number is told.
    public void Fewer_pieces_than_she_wanted_are_said_with_her_quantity(int stock, int wanted)
    {
        var line = Assert.Single(Price([Line(1, wanted, seen: 100)], (1, Offer(stock, 100))).Lines);

        Assert.Equal([CartWarning.QuantityReduced], line.Warnings);
        Assert.Equal((stock, wanted), (line.Quantity, line.PreviousQuantity));
        Assert.Null(line.PreviousUnitPrice);
    }

    [Fact]
    public void A_new_price_and_fewer_pieces_are_both_said()
    {
        var cart = Price([Line(1, 2, seen: 1200)], (1, Offer(1, 1100)));

        var line = Assert.Single(cart.Lines);
        Assert.Equal([CartWarning.PriceChanged, CartWarning.QuantityReduced], line.Warnings);
        Assert.Equal((1200m, 2), (line.PreviousUnitPrice, line.PreviousQuantity));
        Assert.Equal((1100m, 1), (cart.Subtotal, cart.ItemsCount));
    }

    /// <summary>Its price and quantity do not matter while she can only remove it.</summary>
    [Fact]
    public void Sold_out_and_unavailable_are_told_apart_and_said_alone()
    {
        var cart = Price(
            [Line(1, 2), Line(2, 2), Line(3, 2), Line(4, 2)],
            (1, Offer(0, 100)), (2, Offer(20, 100, shown: false)), (3, Offer(20, 100, active: false)));

        Assert.Equal(
            [(1, CartWarning.OutOfStock), (2, CartWarning.Unavailable), (3, CartWarning.Unavailable), (4, CartWarning.Unavailable)],
            cart.Lines.OrderBy(line => line.VariantId).Select(line => (line.VariantId, Assert.Single(line.Warnings))));
        Assert.All(cart.Lines, line => Assert.Equal((null, null), (line.PreviousUnitPrice, line.PreviousQuantity)));
        Assert.Equal((0m, 8), (cart.Subtotal, cart.ItemsCount));
    }

    /// <summary>A hidden product or a choice that is switched off does not come back with new stock.</summary>
    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public void Unavailable_comes_before_sold_out(bool shown, bool active) =>
        Assert.Equal([CartWarning.Unavailable], Assert.Single(Price([Line(1, 1)], (1, Offer(0, 100, shown, active))).Lines).Warnings);

    [Fact]
    public void An_empty_bag_costs_nothing()
    {
        var cart = Price([]);

        Assert.Empty(cart.Lines);
        Assert.Equal((0m, 0), (cart.Subtotal, cart.ItemsCount));
    }
}
