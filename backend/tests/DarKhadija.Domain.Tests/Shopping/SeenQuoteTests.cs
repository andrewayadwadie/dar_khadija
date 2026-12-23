using DarKhadija.Domain.Shopping;
using static DarKhadija.Domain.Tests.Orders.OrderSamples;

namespace DarKhadija.Domain.Tests.Shopping;

/// <summary>T003: what she was shown against what it is now (011, FR-005, SC-000).</summary>
public sealed class SeenQuoteTests
{
    private static readonly SeenQuote Seen = new([new(Dress, 1, 1200), new(Scarf, 2, 100)], 60, 1460);

    private static CheckoutQuote Now(params (int VariantId, int Wanted, int Stock, decimal Price)[] lines) => Now(60, lines);

    private static CheckoutQuote Now(decimal fee, params (int VariantId, int Wanted, int Stock, decimal Price)[] lines) => CheckoutQuote.For(
        CartPricing.Price(
            lines.Select(line => Line(line.VariantId, line.Wanted)),
            lines.ToDictionary(line => line.VariantId, line => Offer(line.Stock, line.Price)), threshold: 5),
        Served(fee), freeShippingThreshold: null).Value;

    private static string? Code(SeenQuote seen, CheckoutQuote now)
    {
        var compared = seen.Compare(now);
        return compared.IsSuccess ? null : compared.Error.Code;
    }

    [Fact]
    public void The_same_is_fine()
    {
        Assert.Null(Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 2, 20, 100))));
        Assert.Null(Code(Seen, Now((Scarf, 2, 2, 100), (Dress, 1, 1, 1200)))); // In another order, with the last pieces.
    }

    [Fact]
    public void A_line_she_saw_reduced_is_fine_while_it_stays_so() =>
        Assert.Null(Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 5, 2, 100))));

    [Theory]
    [InlineData(1)]
    [InlineData(0)]
    public void Fewer_pieces_than_she_saw_is_out_of_stock(int left) =>
        Assert.Equal("OUT_OF_STOCK", Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 2, left, 100))));

    [Fact]
    public void The_stock_is_the_first_reason() =>
        Assert.Equal("OUT_OF_STOCK", Code(Seen, Now(80, (Dress, 1, 20, 1300), (Scarf, 2, 1, 100), (13, 1, 9, 10))));

    [Fact]
    public void Everything_sold_out_is_out_of_stock_too() =>
        Assert.Equal("OUT_OF_STOCK", Code(Seen, Now((Dress, 1, 0, 1200), (Scarf, 2, 0, 100))));

    [Fact]
    public void Other_lines_than_she_saw_is_another_bag()
    {
        Assert.Equal("BAG_CHANGED", Code(Seen, Now((Dress, 1, 20, 1200))));
        Assert.Equal("BAG_CHANGED", Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 2, 20, 100), (13, 1, 9, 10))));
        Assert.Equal("BAG_CHANGED", Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 1, 20, 100)))); // Changed on her phone.
        Assert.Equal("BAG_CHANGED", Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 3, 20, 100))));
    }

    [Fact]
    public void A_line_named_twice_is_another_bag() =>
        Assert.Equal("BAG_CHANGED", Code(
            new SeenQuote([new(Dress, 1, 1200), new(Dress, 1, 1200)], 60, 2460), Now((Dress, 1, 20, 1200), (Scarf, 2, 20, 100))));

    [Fact]
    public void Nothing_to_buy_is_an_empty_bag()
    {
        Assert.Equal("CART_EMPTY", Code(Seen, Now()));
        Assert.Equal("CART_EMPTY", Code(new SeenQuote([], 0, 0), Now((Dress, 1, 0, 1200))));
    }

    [Theory]
    [InlineData(1201, "100", 60)]
    [InlineData(1200, "99.99", 60)]
    [InlineData(1200, "100", 61)]
    [InlineData(1200, "100", 0)]
    [InlineData(1000, "200", 60)] // The same total by chance.
    [InlineData(1210, "100", 50)] // Again, with the fee.
    public void Another_price_or_fee_is_a_changed_price(int dress, string scarf, int fee) =>
        Assert.Equal("PRICE_CHANGED",
            Code(Seen, Now(fee, (Dress, 1, 20, dress), (Scarf, 2, 20, decimal.Parse(scarf, System.Globalization.CultureInfo.InvariantCulture)))));

    [Fact]
    public void A_total_she_did_not_see_is_a_changed_price() =>
        Assert.Equal("PRICE_CHANGED", Code(Seen with { Total = 1459 }, Now((Dress, 1, 20, 1200), (Scarf, 2, 20, 100))));
}
